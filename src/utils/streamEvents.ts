// 서버가 보내는 SSE 이벤트를 클라이언트에서 해석하는 순수 함수들.
// 서버의 server/stream.ts consumeSSE와 같은 규칙이다.

export type StreamEvent =
  | { type: 'delta'; text: string }
  | { type: 'reset' }
  | { type: 'done'; code: string }
  | { type: 'error'; error: string };

export function consumeSSE(buffer: string): { payloads: string[]; rest: string } {
  const lastNewline = buffer.lastIndexOf('\n');
  if (lastNewline === -1) return { payloads: [], rest: buffer };

  const payloads = buffer
    .slice(0, lastNewline)
    .split('\n')
    .map((line) => line.replace(/\r$/, ''))
    .filter((line) => line.startsWith('data:'))
    .map((line) => line.slice('data:'.length).replace(/^ /, ''));

  return { payloads, rest: buffer.slice(lastNewline + 1) };
}

export function parseStreamEvent(payload: string): StreamEvent | null {
  let event: { type?: unknown; text?: unknown; code?: unknown; error?: unknown };
  try {
    event = JSON.parse(payload);
  } catch {
    return null;
  }

  switch (event.type) {
    case 'delta':
      return typeof event.text === 'string' ? { type: 'delta', text: event.text } : null;
    case 'reset':
      return { type: 'reset' };
    case 'done':
      return typeof event.code === 'string' ? { type: 'done', code: event.code } : null;
    case 'error':
      return typeof event.error === 'string' ? { type: 'error', error: event.error } : null;
    default:
      return null;
  }
}
