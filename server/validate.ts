// /api/generate 요청 본문을 검증하는 순수 함수. Request나 env에 직접 묶지 않아 테스트할 수 있다.

export type Provider = 'anthropic' | 'google';

export interface GenerateInput {
  prompt: string;
  apiKey: string;
  provider: Provider;
}

export type ParseResult =
  | { ok: true; input: GenerateInput }
  | { ok: false; status: number; error: string };

// src/utils/validatePrompt.ts의 MAX_PROMPT_LENGTH와 같은 값을 유지한다(서버는 src를 import하지 않는다).
export const MAX_PROMPT_LENGTH = 500;
const MAX_API_KEY_LENGTH = 512;

const PROVIDERS: readonly Provider[] = ['anthropic', 'google'];
const ENV_NAMES: Record<Provider, string> = {
  anthropic: 'ANTHROPIC_API_KEY',
  google: 'GOOGLE_API_KEY',
};

function fail(status: number, error: string): ParseResult {
  return { ok: false, status, error };
}

function isProvider(value: unknown): value is Provider {
  return typeof value === 'string' && (PROVIDERS as readonly string[]).includes(value);
}

export function parseGenerateBody(
  body: unknown,
  envKeys: Record<Provider, string | undefined>,
): ParseResult {
  if (typeof body !== 'object' || body === null) {
    return fail(400, 'Invalid request body');
  }

  const { prompt, apiKey, provider = 'anthropic' } = body as Record<string, unknown>;

  // 길이는 앞뒤 공백을 뺀 뒤 센다. 클라이언트 validatePrompt와 같은 기준이어야 한다.
  const trimmedPrompt = typeof prompt === 'string' ? prompt.trim() : '';
  if (trimmedPrompt === '') {
    return fail(400, 'Prompt is required');
  }
  if (trimmedPrompt.length > MAX_PROMPT_LENGTH) {
    return fail(400, `Prompt must be ${MAX_PROMPT_LENGTH} characters or fewer`);
  }
  if (apiKey !== undefined && typeof apiKey !== 'string') {
    return fail(400, 'apiKey must be a string');
  }
  if (typeof apiKey === 'string' && apiKey.length > MAX_API_KEY_LENGTH) {
    return fail(400, 'apiKey is too long');
  }
  if (!isProvider(provider)) {
    return fail(400, 'Unsupported provider');
  }

  // 클라이언트 키가 우선이고, 없으면 서버 env 키를 쓴다. 객체 프로토타입 이름은 조회하지 않는다.
  const envValue = Object.prototype.hasOwnProperty.call(envKeys, provider)
    ? envKeys[provider]
    : undefined;
  const clientKey = typeof apiKey === 'string' ? apiKey.trim() : '';
  const key = clientKey || envValue;

  if (!key) {
    return fail(400, `API key is required. Set ${ENV_NAMES[provider]} in .env or enter it manually.`);
  }

  return { ok: true, input: { prompt: trimmedPrompt, apiKey: key, provider } };
}
