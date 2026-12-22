import { describe, it, expect } from 'vitest';
import { parseGenerateBody } from './validate';

const NO_ENV = { anthropic: undefined, google: undefined };
const WITH_ENV = { anthropic: 'env-anthropic', google: 'env-google' };

describe('parseGenerateBody', () => {
  it('정상 요청을 provider와 키를 포함해 돌려준다', () => {
    const result = parseGenerateBody({ prompt: '버튼', apiKey: 'k', provider: 'google' }, NO_ENV);
    expect(result).toEqual({
      ok: true,
      input: { prompt: '버튼', apiKey: 'k', provider: 'google' },
    });
  });

  it('본문이 객체가 아니면 400을 돌려준다', () => {
    expect(parseGenerateBody(null, NO_ENV)).toMatchObject({ ok: false, status: 400 });
    expect(parseGenerateBody('text', NO_ENV)).toMatchObject({ ok: false, status: 400 });
  });

  it('prompt가 문자열이 아니면 400을 돌려준다', () => {
    expect(parseGenerateBody({ prompt: 123, apiKey: 'k' }, NO_ENV)).toMatchObject({
      ok: false,
      status: 400,
    });
  });

  it('공백만 있는 prompt는 400을 돌려준다', () => {
    expect(parseGenerateBody({ prompt: '   ', apiKey: 'k' }, NO_ENV)).toMatchObject({
      ok: false,
      status: 400,
    });
  });

  it('500자를 넘는 prompt는 400을 돌려준다', () => {
    const result = parseGenerateBody({ prompt: 'a'.repeat(501), apiKey: 'k' }, NO_ENV);
    expect(result).toMatchObject({ ok: false, status: 400 });
  });

  it('길이는 앞뒤 공백을 뺀 뒤 센다(클라이언트 validatePrompt와 같은 기준)', () => {
    const result = parseGenerateBody({ prompt: `${'a'.repeat(500)}\n  `, apiKey: 'k' }, NO_ENV);
    expect(result.ok).toBe(true);
  });

  it('앞뒤 공백을 뺀 뒤 501자이면 400을 돌려준다', () => {
    const result = parseGenerateBody({ prompt: ` ${'a'.repeat(501)} `, apiKey: 'k' }, NO_ENV);
    expect(result).toMatchObject({ ok: false, status: 400 });
  });

  it('공백만 있는 apiKey는 없는 것으로 보고 env 키로 폴백한다', () => {
    const result = parseGenerateBody({ prompt: '버튼', apiKey: '   ', provider: 'google' }, WITH_ENV);
    expect(result.ok && result.input.apiKey).toBe('env-google');
  });

  it('정확히 500자인 prompt는 허용한다', () => {
    const result = parseGenerateBody({ prompt: 'a'.repeat(500), apiKey: 'k' }, NO_ENV);
    expect(result.ok).toBe(true);
  });

  it('apiKey가 문자열이 아니면 400을 돌려준다', () => {
    expect(parseGenerateBody({ prompt: '버튼', apiKey: { x: 1 } }, NO_ENV)).toMatchObject({
      ok: false,
      status: 400,
    });
  });

  it('알 수 없는 provider는 400을 돌려준다', () => {
    expect(
      parseGenerateBody({ prompt: '버튼', apiKey: 'k', provider: 'openai' }, NO_ENV),
    ).toMatchObject({ ok: false, status: 400 });
  });

  it('Object 프로토타입 이름(constructor)을 provider로 받으면 400을 돌려준다', () => {
    expect(
      parseGenerateBody({ prompt: '버튼', provider: 'constructor' }, WITH_ENV),
    ).toMatchObject({ ok: false, status: 400 });
  });

  it('provider를 생략하면 anthropic을 쓴다', () => {
    const result = parseGenerateBody({ prompt: '버튼', apiKey: 'k' }, NO_ENV);
    expect(result.ok && result.input.provider).toBe('anthropic');
  });

  it('클라이언트 키가 없으면 서버 env 키를 쓴다', () => {
    const result = parseGenerateBody({ prompt: '버튼', provider: 'google' }, WITH_ENV);
    expect(result.ok && result.input.apiKey).toBe('env-google');
  });

  it('키가 어디에도 없으면 400을 돌려준다', () => {
    expect(parseGenerateBody({ prompt: '버튼', provider: 'google' }, NO_ENV)).toMatchObject({
      ok: false,
      status: 400,
    });
  });
});
