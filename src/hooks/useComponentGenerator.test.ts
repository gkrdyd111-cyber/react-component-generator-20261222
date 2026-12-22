import { describe, it, expect, vi, afterEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';
import { useComponentGenerator } from './useComponentGenerator';

const STORED = [
  {
    id: 'a',
    prompt: '저장된 카드',
    code: 'render(<div />)',
    createdAt: '2026-01-02T03:04:05.000Z',
  },
];

afterEach(() => {
  vi.unstubAllGlobals();
});

const encoder = new TextEncoder();

function sseChunk(event: object): Uint8Array {
  return encoder.encode(`data: ${JSON.stringify(event)}\n\n`);
}

function streamOf(events: object[]): ReadableStream<Uint8Array> {
  return new ReadableStream<Uint8Array>({
    start(controller) {
      for (const event of events) controller.enqueue(sseChunk(event));
      controller.close();
    },
  });
}

function mockStream(events: object[]) {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue({ ok: true, body: streamOf(events) }),
  );
}

function mockGenerateOk(code = 'render(<b />)') {
  mockStream([
    { type: 'delta', text: code },
    { type: 'done', code },
  ]);
}

describe('useComponentGenerator 저장', () => {
  it('저장된 컴포넌트를 복원하고 createdAt을 Date로 되돌린다', () => {
    localStorage.setItem('rcg:components', JSON.stringify(STORED));
    const { result } = renderHook(() => useComponentGenerator());

    expect(result.current.components).toHaveLength(1);
    expect(result.current.components[0].prompt).toBe('저장된 카드');
    expect(result.current.components[0].createdAt).toBeInstanceOf(Date);
    expect(result.current.components[0].createdAt.toISOString()).toBe('2026-01-02T03:04:05.000Z');
  });

  it('생성한 컴포넌트가 저장되어 다시 마운트해도 남아 있다', async () => {
    mockGenerateOk('render(<b />)');
    const first = renderHook(() => useComponentGenerator());
    await act(() => first.result.current.generate('굵은 글씨', undefined, 'google'));
    await waitFor(() => expect(first.result.current.components).toHaveLength(1));
    first.unmount();

    const second = renderHook(() => useComponentGenerator());
    expect(second.result.current.components).toHaveLength(1);
    expect(second.result.current.components[0].code).toBe('render(<b />)');
  });

  it('삭제한 컴포넌트는 다시 마운트해도 나타나지 않는다', () => {
    localStorage.setItem('rcg:components', JSON.stringify(STORED));
    const first = renderHook(() => useComponentGenerator());
    expect(first.result.current.components).toHaveLength(1);
    act(() => first.result.current.removeComponent('a'));
    first.unmount();

    const second = renderHook(() => useComponentGenerator());
    expect(second.result.current.components).toEqual([]);
  });

  it('전체 삭제도 저장소에 반영된다', () => {
    localStorage.setItem('rcg:components', JSON.stringify(STORED));
    const first = renderHook(() => useComponentGenerator());
    expect(first.result.current.components).toHaveLength(1);
    act(() => first.result.current.clearAll());
    first.unmount();

    const second = renderHook(() => useComponentGenerator());
    expect(second.result.current.components).toEqual([]);
  });

  it('저장된 데이터 형식이 잘못되면 빈 목록으로 시작한다', () => {
    localStorage.setItem('rcg:components', JSON.stringify([{ id: 1, prompt: null }]));
    const { result } = renderHook(() => useComponentGenerator());
    expect(result.current.components).toEqual([]);
  });

  it('createdAt이 올바른 날짜가 아니면 빈 목록으로 시작한다', () => {
    localStorage.setItem(
      'rcg:components',
      JSON.stringify([{ ...STORED[0], createdAt: 'not a date' }]),
    );
    const { result } = renderHook(() => useComponentGenerator());
    expect(result.current.components).toEqual([]);
  });
});

describe('useComponentGenerator 스트리밍', () => {
  it('delta 이벤트마다 streamingCode에 텍스트가 누적된다', async () => {
    let controller!: ReadableStreamDefaultController<Uint8Array>;
    const body = new ReadableStream<Uint8Array>({
      start(c) {
        controller = c;
      },
    });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, body }));

    const { result } = renderHook(() => useComponentGenerator());
    let pending!: Promise<void>;
    act(() => {
      pending = result.current.generate('버튼', undefined, 'google');
    });
    expect(result.current.isLoading).toBe(true);
    expect(result.current.streamingPrompt).toBe('버튼');

    await act(async () => {
      controller.enqueue(sseChunk({ type: 'delta', text: 'const A' }));
    });
    await waitFor(() => expect(result.current.streamingCode).toBe('const A'));

    await act(async () => {
      controller.enqueue(sseChunk({ type: 'delta', text: ' = 1;' }));
    });
    await waitFor(() => expect(result.current.streamingCode).toBe('const A = 1;'));

    await act(async () => {
      controller.enqueue(sseChunk({ type: 'done', code: 'const A = 1;\nrender(<A />);' }));
      controller.close();
      await pending;
    });
    expect(result.current.isLoading).toBe(false);
    expect(result.current.streamingCode).toBe('');
    expect(result.current.components[0].code).toBe('const A = 1;\nrender(<A />);');
  });

  it('reset 이벤트가 오면 이전 시도의 결과를 버리고 새 결과를 쓴다', async () => {
    mockStream([
      { type: 'delta', text: '잘못된 시도' },
      { type: 'reset' },
      { type: 'delta', text: 'ok' },
      { type: 'done', code: 'ok' },
    ]);
    const { result } = renderHook(() => useComponentGenerator());
    await act(() => result.current.generate('p', undefined, 'google'));
    expect(result.current.components).toHaveLength(1);
    expect(result.current.components[0].code).toBe('ok');
  });

  it('reset이 오면 도착 즉시 streamingCode가 비워진다(중간 시점 확인)', async () => {
    let controller!: ReadableStreamDefaultController<Uint8Array>;
    const body = new ReadableStream<Uint8Array>({
      start(c) {
        controller = c;
      },
    });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, body }));

    const { result } = renderHook(() => useComponentGenerator());
    let pending!: Promise<void>;
    act(() => {
      pending = result.current.generate('p', undefined, 'google');
    });

    await act(async () => {
      controller.enqueue(sseChunk({ type: 'delta', text: '잘못된 시도' }));
    });
    await waitFor(() => expect(result.current.streamingCode).toBe('잘못된 시도'));

    await act(async () => {
      controller.enqueue(sseChunk({ type: 'reset' }));
    });
    await waitFor(() => expect(result.current.streamingCode).toBe(''));

    await act(async () => {
      controller.enqueue(sseChunk({ type: 'done', code: 'ok' }));
      controller.close();
      await pending;
    });
    expect(result.current.components[0].code).toBe('ok');
  });

  it('네트워크 오류(fetch reject)면 error를 설정하고 스트리밍 상태를 비운다', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    const { result } = renderHook(() => useComponentGenerator());
    await act(() => result.current.generate('p', undefined, 'google'));
    expect(result.current.error).toBe('Failed to fetch');
    expect(result.current.isLoading).toBe(false);
    expect(result.current.streamingPrompt).toBe('');
    expect(result.current.streamingCode).toBe('');
  });

  it('응답 본문이 없으면 error를 설정한다', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, body: null }));
    const { result } = renderHook(() => useComponentGenerator());
    await act(() => result.current.generate('p', undefined, 'google'));
    expect(result.current.error).toBe('생성 응답을 읽을 수 없습니다.');
  });

  it('error 이벤트면 error를 설정하고 컴포넌트를 추가하지 않는다', async () => {
    mockStream([{ type: 'error', error: 'boom' }]);
    const { result } = renderHook(() => useComponentGenerator());
    await act(() => result.current.generate('p', undefined, 'google'));
    expect(result.current.error).toBe('boom');
    expect(result.current.components).toEqual([]);
  });

  it('done 없이 스트림이 끝나면 중간에 끊겼다는 error를 설정한다', async () => {
    mockStream([{ type: 'delta', text: 'const' }]);
    const { result } = renderHook(() => useComponentGenerator());
    await act(() => result.current.generate('p', undefined, 'google'));
    expect(result.current.error).toBe('생성이 중간에 끊겼습니다.');
    expect(result.current.components).toEqual([]);
  });

  it('HTTP 오류 응답이면 서버가 준 메시지를 error로 설정한다', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        json: async () => ({ error: 'API key is required' }),
      }),
    );
    const { result } = renderHook(() => useComponentGenerator());
    await act(() => result.current.generate('p', undefined, 'google'));
    expect(result.current.error).toBe('API key is required');
    expect(result.current.components).toEqual([]);
  });

  it('HTTP 오류 본문이 JSON이 아니어도 깨지지 않고 기본 메시지를 설정한다', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        json: async () => {
          throw new SyntaxError('Unexpected token <');
        },
      }),
    );
    const { result } = renderHook(() => useComponentGenerator());
    await act(() => result.current.generate('p', undefined, 'google'));
    expect(result.current.error).toBe('Failed to generate component');
  });
});
