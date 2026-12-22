import { describe, it, expect } from 'vitest';
import { toClientError } from './errors';

describe('toClientError', () => {
  it('503이 포함된 메시지는 과부하 503 응답이 된다', () => {
    expect(toClientError('Gemini API error: 503')).toEqual({
      status: 503,
      error: 'API 서버가 일시적으로 과부하 상태입니다. 잠시 후 다시 시도해주세요.',
    });
  });

  it('429가 포함된 메시지는 요청 과다 429 응답이 된다', () => {
    expect(toClientError('Claude API error: 429')).toEqual({
      status: 429,
      error: '요청이 너무 많습니다. 잠시 후 다시 시도해주세요.',
    });
  });

  it('그 밖의 메시지는 500과 원래 메시지를 그대로 돌려준다', () => {
    expect(toClientError('Claude API error: 401')).toEqual({
      status: 500,
      error: 'Claude API error: 401',
    });
  });
});
