// SSE 응답 생성과 폴백 스트리밍을 묶는 모듈. 라우트(index.ts)에서 배선만 하고, 동작은 여기서 테스트한다.
import type { StreamHooks } from './stream';
import { formatSSE, runGenerateStream } from './stream';
import { withModelFallback, isNonRetryable } from './fallback';

/**
 * 생성 한 번을 SSE 응답으로 바꾼다.
 * 클라이언트가 연결을 끊으면(cancel) signal을 abort해 업스트림 요청도 중단한다.
 */
export function createSSEResponse(
  run: (hooks: StreamHooks, signal: AbortSignal) => Promise<void>,
  finalize: (raw: string) => string,
  headers: Record<string, string>,
): Response {
  const encoder = new TextEncoder();
  const abort = new AbortController();
  let closed = false;

  const body = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (event: unknown) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(formatSSE(event)));
        } catch {
          closed = true;
        }
      };

      await runGenerateStream((hooks) => run(hooks, abort.signal), finalize, send);

      closed = true;
      try {
        controller.close();
      } catch {
        // 이미 취소된 스트림이면 닫을 필요가 없다.
      }
    },
    cancel() {
      closed = true;
      abort.abort();
    },
  });

  return new Response(body, { headers });
}

/**
 * 모델 목록을 순서대로 스트리밍한다. 조각을 보낸 뒤 실패해 다음 모델로 넘어갈 때만 reset을 보낸다.
 * 잘림이나 중단된 요청은 다른 모델로 바꿔도 해결되지 않으므로 폴백하지 않는다.
 */
export async function streamWithFallback(
  models: string[],
  streamModel: (model: string, onText: (text: string) => void, signal: AbortSignal) => Promise<void>,
  hooks: StreamHooks,
  signal: AbortSignal,
): Promise<void> {
  let attempted = false;
  let emitted = false;
  const onText = (text: string) => {
    emitted = true;
    hooks.onText(text);
  };
  await withModelFallback(
    models,
    (model) => {
      // 이전 시도가 조각을 보냈을 때만 지운다. 조각 없이 실패했다면 화면에 지울 것이 없다.
      if (attempted && emitted) {
        hooks.onRetry();
        emitted = false;
      }
      attempted = true;
      return streamModel(model, onText, signal);
    },
    (err) => !signal.aborted && !isNonRetryable(err),
  );
}
