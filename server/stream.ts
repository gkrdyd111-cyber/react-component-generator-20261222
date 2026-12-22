// 스트리밍(SSE) 입출력을 다루는 순수 함수들. 부수효과(Bun.serve 등)가 없다.

import { toClientError, EMPTY_OUTPUT_MESSAGE } from './errors';

/**
 * 버퍼에서 완성된 `data:` 줄의 payload를 꺼낸다.
 * 마지막 줄바꿈 뒤의 미완성 부분은 rest로 돌려줘 다음 청크와 이어 붙인다.
 */
export function consumeSSE(buffer: string): { payloads: string[]; rest: string } {
  const lastNewline = buffer.lastIndexOf('\n');
  if (lastNewline === -1) return { payloads: [], rest: buffer };

  const complete = buffer.slice(0, lastNewline);
  const rest = buffer.slice(lastNewline + 1);

  const payloads = complete
    .split('\n')
    .map((line) => line.replace(/\r$/, ''))
    .filter((line) => line.startsWith('data:'))
    .map((line) => line.slice('data:'.length).replace(/^ /, ''));

  return { payloads, rest };
}

/** 이벤트 객체를 SSE 한 건(data 줄 + 빈 줄)으로 직렬화한다. */
export function formatSSE(event: unknown): string {
  return `data: ${JSON.stringify(event)}\n\n`;
}

const PARSE_ERROR = 'Upstream stream parse error';

function parseJSON<T>(payload: string): T {
  try {
    return JSON.parse(payload) as T;
  } catch {
    throw new Error(PARSE_ERROR);
  }
}

/**
 * Anthropic 스트림 이벤트에서 텍스트 델타만 꺼낸다.
 * 스트림 도중 온 error 이벤트는 상태 코드가 담긴 메시지로 던진다(toClientError 매핑용).
 */
export function parseAnthropicEvent(payload: string): string {
  const event = parseJSON<{
    type?: string;
    error?: { type?: string };
    delta?: { type?: string; text?: string };
  }>(payload);

  if (event.type === 'error') {
    if (event.error?.type === 'overloaded_error') {
      throw new Error('Claude API error: 503 overloaded');
    }
    if (event.error?.type === 'rate_limit_error') {
      throw new Error('Claude API error: 429 rate limited');
    }
    throw new Error('Claude API stream error');
  }
  if (event.type === 'content_block_delta' && event.delta?.type === 'text_delta') {
    return event.delta.text ?? '';
  }
  return '';
}

/** Google 스트림 청크에서 텍스트와 finishReason을 꺼낸다. */
export function parseGoogleEvent(payload: string): { text: string; finishReason?: string } {
  const data = parseJSON<{
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> };
      finishReason?: string;
    }>;
  }>(payload);
  const candidate = data.candidates?.[0];
  const text = candidate?.content?.parts?.map((part) => part.text ?? '').join('') ?? '';
  return candidate?.finishReason
    ? { text, finishReason: candidate.finishReason }
    : { text };
}

/**
 * fetch 응답 본문(SSE)을 읽어 완성된 data payload마다 콜백을 호출한다.
 * 콜백이 던지거나 읽기가 실패하면 업스트림 스트림을 취소해 연결을 정리한다.
 */
export async function forEachSSEPayload(
  body: ReadableStream<Uint8Array>,
  onPayload: (payload: string) => void,
): Promise<void> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const result = consumeSSE(buffer);
      buffer = result.rest;
      result.payloads.forEach(onPayload);
    }

    buffer += decoder.decode();
    consumeSSE(`${buffer}\n`).payloads.forEach(onPayload);
  } catch (err) {
    await reader.cancel().catch(() => {});
    throw err;
  }
}

export interface StreamHooks {
  /** 코드 조각 한 덩어리를 클라이언트로 보낸다. */
  onText: (text: string) => void;
  /** 폴백으로 다시 시도한다. 이미 보낸 조각이 있으면 클라이언트가 지우도록 reset을 보낸다. */
  onRetry: () => void;
}

/**
 * 생성 한 번을 SSE 이벤트 흐름으로 바꾼다.
 * - 출력이 비면 done 대신 error
 * - 성공 시 finalize(정규화)된 코드로 done
 * - 실패는 클라이언트용 메시지로 바꿔 error 이벤트로 보낸다(예외를 밖으로 던지지 않는다)
 */
export async function runGenerateStream(
  generate: (hooks: StreamHooks) => Promise<void>,
  finalize: (raw: string) => string,
  send: (event: unknown) => void,
): Promise<void> {
  let accumulated = '';

  const hooks: StreamHooks = {
    onText: (text) => {
      accumulated += text;
      send({ type: 'delta', text });
    },
    onRetry: () => {
      if (accumulated === '') return;
      accumulated = '';
      send({ type: 'reset' });
    },
  };

  try {
    await generate(hooks);
    if (accumulated.trim() === '') {
      send({ type: 'error', error: EMPTY_OUTPUT_MESSAGE });
      return;
    }
    send({ type: 'done', code: finalize(accumulated) });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    send({ type: 'error', error: toClientError(message).error });
  }
}
