import { TRUNCATED_MESSAGE } from './errors';

// 모델 목록을 순서대로 시도하고, 실패하면 다음 모델로 폴백한다.
// 첫 성공 결과를 반환하고, 모두 실패하면 마지막 에러를 던진다.
// shouldFallback이 false를 돌려준 에러는 다음 모델로 넘어가지 않고 바로 던진다.
export async function withModelFallback<T>(
  models: string[],
  attempt: (model: string) => Promise<T>,
  shouldFallback: (err: unknown) => boolean = () => true,
): Promise<T> {
  if (models.length === 0) {
    throw new Error('시도할 모델이 없습니다.');
  }

  let lastError: unknown;
  for (const model of models) {
    try {
      return await attempt(model);
    } catch (err) {
      lastError = err;
      if (!shouldFallback(err)) throw err;
    }
  }
  throw lastError;
}

/** 다른 모델로 바꿔도 해결되지 않는 에러: 잘림(과금 대상)과 요청 중단. */
export function isNonRetryable(err: unknown): boolean {
  if (err instanceof Error && err.message === TRUNCATED_MESSAGE) return true;
  return typeof err === 'object' && err !== null && 'name' in err && err.name === 'AbortError';
}
