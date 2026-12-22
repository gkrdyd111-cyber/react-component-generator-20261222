import { describe, it, expect, vi } from 'vitest';
import { createSSEResponse, streamWithFallback } from './streamResponse';

const HEADERS = { 'Content-Type': 'text/event-stream' };

async function readEvents(response: Response): Promise<Array<Record<string, unknown>>> {
  const text = await response.text();
  return text
    .split('\n\n')
    .filter((chunk) => chunk.startsWith('data: '))
    .map((chunk) => JSON.parse(chunk.slice('data: '.length)) as Record<string, unknown>);
}

describe('createSSEResponse', () => {
  it('run이 보낸 delta와 done을 SSE 이벤트로 전달한다', async () => {
    const response = createSSEResponse(
      async ({ onText }) => {
        onText('const A');
        onText(' = 1');
      },
      (raw) => `${raw};`,
      HEADERS,
    );

    expect(response.headers.get('Content-Type')).toBe('text/event-stream');
    expect(await readEvents(response)).toEqual([
      { type: 'delta', text: 'const A' },
      { type: 'delta', text: ' = 1' },
      { type: 'done', code: 'const A = 1;' },
    ]);
  });

  it('클라이언트가 연결을 끊으면(cancel) signal을 abort한다', async () => {
    let aborted = false;
    const response = createSSEResponse(
      async (_hooks, signal) => {
        await new Promise<void>((resolve) => {
          signal.addEventListener('abort', () => {
            aborted = true;
            resolve();
          });
        });
        throw new DOMException('aborted', 'AbortError');
      },
      (raw) => raw,
      HEADERS,
    );

    const reader = response.body!.getReader();
    await reader.cancel();
    await vi.waitFor(() => expect(aborted).toBe(true));
  });

  it('run이 실패하면 클라이언트용 메시지로 error 이벤트를 보낸다', async () => {
    const response = createSSEResponse(
      async () => {
        throw new Error('Gemini API error: 503');
      },
      (raw) => raw,
      HEADERS,
    );

    expect(await readEvents(response)).toEqual([
      {
        type: 'error',
        error: 'API 서버가 일시적으로 과부하 상태입니다. 잠시 후 다시 시도해주세요.',
      },
    ]);
  });
});

describe('streamWithFallback', () => {
  it('첫 모델이 조각을 보낸 뒤 실패하면 reset을 보내고 다음 모델의 조각을 이어 보낸다', async () => {
    const events: string[] = [];
    const hooks = {
      onText: (text: string) => events.push(`delta:${text}`),
      onRetry: () => events.push('reset'),
    };

    await streamWithFallback(
      ['m1', 'm2'],
      async (model, onText) => {
        if (model === 'm1') {
          onText('잘못된');
          throw new Error('Gemini API error: 503');
        }
        onText('ok');
      },
      hooks,
      new AbortController().signal,
    );

    expect(events).toEqual(['delta:잘못된', 'reset', 'delta:ok']);
  });

  it('첫 모델이 조각 없이 실패하면 reset을 보내지 않는다', async () => {
    const events: string[] = [];
    const hooks = {
      onText: (text: string) => events.push(`delta:${text}`),
      onRetry: () => events.push('reset'),
    };

    await streamWithFallback(
      ['m1', 'm2'],
      async (model, onText) => {
        if (model === 'm1') throw new Error('Gemini API error: 503');
        onText('ok');
      },
      hooks,
      new AbortController().signal,
    );

    expect(events).toEqual(['delta:ok']);
  });

  it('잘림(MAX_TOKENS) 에러는 다음 모델로 재시도하지 않는다', async () => {
    const streamModel = vi.fn(async () => {
      throw new Error('생성된 코드가 너무 길어 잘렸습니다. 더 간단한 컴포넌트를 요청해주세요.');
    });

    await expect(
      streamWithFallback(
        ['m1', 'm2'],
        streamModel,
        { onText: () => {}, onRetry: () => {} },
        new AbortController().signal,
      ),
    ).rejects.toThrow('너무 길어 잘렸습니다');
    expect(streamModel).toHaveBeenCalledTimes(1);
  });

  it('요청이 중단된 뒤에는 다음 모델을 시도하지 않는다', async () => {
    const controller = new AbortController();
    const streamModel = vi.fn(async () => {
      controller.abort();
      throw new DOMException('aborted', 'AbortError');
    });

    await expect(
      streamWithFallback(
        ['m1', 'm2'],
        streamModel,
        { onText: () => {}, onRetry: () => {} },
        controller.signal,
      ),
    ).rejects.toThrow();
    expect(streamModel).toHaveBeenCalledTimes(1);
  });
});
