import { describe, it, expect } from 'vitest';
import {
  consumeSSE,
  formatSSE,
  parseAnthropicEvent,
  parseGoogleEvent,
  forEachSSEPayload,
  runGenerateStream,
} from './stream';

function collectEvents() {
  const events: Array<Record<string, unknown>> = [];
  const send = (event: unknown) => {
    events.push(event as Record<string, unknown>);
  };
  return { events, send };
}

const ok = (code: string) => ({ type: 'done', code });

describe('consumeSSE', () => {
  it('완성된 data 줄만 payload로 꺼내고 미완성 부분은 rest로 남긴다', () => {
    const result = consumeSSE('data: {"a":1}\n\ndata: {"b"');
    expect(result.payloads).toEqual(['{"a":1}']);
    expect(result.rest).toBe('data: {"b"');
  });

  it('CRLF 줄바꿈도 처리한다', () => {
    const result = consumeSSE('data: x\r\n\r\n');
    expect(result.payloads).toEqual(['x']);
    expect(result.rest).toBe('');
  });

  it('data가 아닌 줄(event:, 주석)은 무시한다', () => {
    const result = consumeSSE('event: ping\n: comment\ndata: x\n');
    expect(result.payloads).toEqual(['x']);
    expect(result.rest).toBe('');
  });
});

describe('formatSSE', () => {
  it('이벤트 객체를 data 줄 하나와 빈 줄로 직렬화한다', () => {
    expect(formatSSE({ type: 'delta', text: 'a\nb' })).toBe(
      'data: {"type":"delta","text":"a\\nb"}\n\n',
    );
  });
});

describe('parseAnthropicEvent', () => {
  it('text_delta 이벤트에서 텍스트를 꺼낸다', () => {
    const payload = JSON.stringify({
      type: 'content_block_delta',
      index: 0,
      delta: { type: 'text_delta', text: 'hi' },
    });
    expect(parseAnthropicEvent(payload)).toBe('hi');
  });

  it('텍스트가 없는 이벤트는 빈 문자열을 돌려준다', () => {
    const payload = JSON.stringify({ type: 'message_start', message: {} });
    expect(parseAnthropicEvent(payload)).toBe('');
  });
});

describe('parseGoogleEvent', () => {
  it('첫 후보의 parts 텍스트를 꺼낸다', () => {
    const payload = JSON.stringify({
      candidates: [{ content: { parts: [{ text: 'hi' }] } }],
    });
    expect(parseGoogleEvent(payload)).toEqual({ text: 'hi' });
  });

  it('finishReason이 있으면 함께 돌려준다', () => {
    const payload = JSON.stringify({
      candidates: [{ content: { parts: [{ text: '' }] }, finishReason: 'MAX_TOKENS' }],
    });
    expect(parseGoogleEvent(payload)).toEqual({ text: '', finishReason: 'MAX_TOKENS' });
  });

  it('candidates가 없으면 빈 텍스트를 돌려준다', () => {
    expect(parseGoogleEvent(JSON.stringify({}))).toEqual({ text: '' });
  });
});

describe('forEachSSEPayload', () => {
  it('여러 청크에 걸쳐 나뉜 이벤트도 순서대로 payload를 전달한다', async () => {
    const enc = new TextEncoder();
    const chunks = ['data: {"a"', ':1}\n\ndata: {"b":2}\n', '\n'];
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        for (const chunk of chunks) controller.enqueue(enc.encode(chunk));
        controller.close();
      },
    });

    const received: string[] = [];
    await forEachSSEPayload(body, (payload) => received.push(payload));
    expect(received).toEqual(['{"a":1}', '{"b":2}']);
  });

  it('마지막 줄에 줄바꿈이 없어도 payload를 전달한다', async () => {
    const enc = new TextEncoder();
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(enc.encode('data: last'));
        controller.close();
      },
    });

    const received: string[] = [];
    await forEachSSEPayload(body, (payload) => received.push(payload));
    expect(received).toEqual(['last']);
  });

  it('콜백이 던지면 업스트림 스트림을 취소한다', async () => {
    let cancelled = false;
    const enc = new TextEncoder();
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(enc.encode('data: a\n\ndata: b\n\n'));
      },
      cancel() {
        cancelled = true;
      },
    });

    await expect(
      forEachSSEPayload(body, () => {
        throw new Error('stop');
      }),
    ).rejects.toThrow('stop');
    expect(cancelled).toBe(true);
  });
});

describe('스트림 에러 처리', () => {
  it('Anthropic 스트림 중 overloaded 에러 이벤트는 503 메시지로 던진다', () => {
    const payload = JSON.stringify({
      type: 'error',
      error: { type: 'overloaded_error', message: 'Overloaded' },
    });
    expect(() => parseAnthropicEvent(payload)).toThrow(/503/);
  });

  it('Google 청크가 JSON이 아니면 상태 코드 없는 고정 파싱 메시지로 던진다', () => {
    expect(() => parseGoogleEvent('<html>')).toThrow('Upstream stream parse error');
  });

  it('Anthropic rate_limit 에러 이벤트는 429 메시지로 던진다', () => {
    const payload = JSON.stringify({
      type: 'error',
      error: { type: 'rate_limit_error', message: 'Too many' },
    });
    expect(() => parseAnthropicEvent(payload)).toThrow(/429/);
  });

  it('그 밖의 Anthropic 에러 이벤트는 일반 스트림 에러로 던진다', () => {
    const payload = JSON.stringify({
      type: 'error',
      error: { type: 'api_error', message: 'boom' },
    });
    expect(() => parseAnthropicEvent(payload)).toThrow('Claude API stream error');
  });

  it('Google 여러 part의 텍스트를 이어 붙인다', () => {
    const payload = JSON.stringify({
      candidates: [{ content: { parts: [{ text: 'a' }, { text: 'b' }] } }],
    });
    expect(parseGoogleEvent(payload)).toEqual({ text: 'ab' });
  });
});

describe('runGenerateStream', () => {
  it('delta를 보내고 정규화된 코드로 done을 보낸다', async () => {
    const { events, send } = collectEvents();
    await runGenerateStream(
      async ({ onText }) => {
        onText('const A');
        onText(' = 1');
      },
      (raw) => `${raw};`,
      send,
    );
    expect(events).toEqual([
      { type: 'delta', text: 'const A' },
      { type: 'delta', text: ' = 1' },
      ok('const A = 1;'),
    ]);
  });

  it('출력이 비어 있으면 done 대신 error를 보낸다', async () => {
    const { events, send } = collectEvents();
    await runGenerateStream(async () => {}, (raw) => raw, send);
    expect(events).toEqual([{ type: 'error', error: '생성된 코드가 비어 있습니다.' }]);
  });

  it('delta를 보낸 뒤 재시도하면 reset을 보낸다', async () => {
    const { events, send } = collectEvents();
    await runGenerateStream(
      async ({ onText, onRetry }) => {
        onText('잘못된');
        onRetry();
        onText('ok');
      },
      (raw) => raw,
      send,
    );
    expect(events.map((e) => e.type)).toEqual(['delta', 'reset', 'delta', 'done']);
  });

  it('아직 delta를 보내기 전에 재시도하면 reset을 보내지 않는다', async () => {
    const { events, send } = collectEvents();
    await runGenerateStream(
      async ({ onText, onRetry }) => {
        onRetry();
        onText('ok');
      },
      (raw) => raw,
      send,
    );
    expect(events.map((e) => e.type)).toEqual(['delta', 'done']);
  });

  it('업스트림 에러는 클라이언트용 메시지로 바꿔 error 이벤트로 보낸다', async () => {
    const { events, send } = collectEvents();
    await runGenerateStream(
      async () => {
        throw new Error('Gemini API error: 503');
      },
      (raw) => raw,
      send,
    );
    expect(events).toEqual([
      {
        type: 'error',
        error: 'API 서버가 일시적으로 과부하 상태입니다. 잠시 후 다시 시도해주세요.',
      },
    ]);
  });
});
