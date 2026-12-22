import type { Provider } from '../types';

export const PROVIDERS: Provider[] = ['anthropic', 'google'];

export type ApiKeys = Record<Provider, string>;

export const EMPTY_API_KEYS: ApiKeys = { anthropic: '', google: '' };

/** 저장된 값이 올바른 Provider가 아니면 에러를 던진다(useLocalStorage가 초기값으로 되돌린다). */
export function parseProvider(raw: string): Provider {
  const value: unknown = JSON.parse(raw);
  if (!PROVIDERS.includes(value as Provider)) throw new Error('invalid provider');
  return value as Provider;
}

/** Provider별 API 키 객체인지 검증한다. 모든 값은 문자열이어야 한다. */
export function parseApiKeys(raw: string): ApiKeys {
  const value: unknown = JSON.parse(raw);
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error('invalid api keys');
  }
  const record = value as Record<string, unknown>;
  const keys = { ...EMPTY_API_KEYS };
  for (const provider of PROVIDERS) {
    const key = record[provider] ?? '';
    if (typeof key !== 'string') throw new Error('invalid api key');
    keys[provider] = key;
  }
  return keys;
}
