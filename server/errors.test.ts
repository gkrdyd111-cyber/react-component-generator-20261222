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

  it('상태 코드가 담긴 업스트림 메시지는 500과 그 메시지를 그대로 돌려준다', () => {
    expect(toClientError('Claude API error: 401')).toEqual({
      status: 500,
      error: 'Claude API error: 401',
    });
  });

  it('허용되지 않은 원문 메시지(URL 등)는 고정 문구로 바꿔 키 노출을 막는다', () => {
    const leaked =
      'request to https://generativelanguage.googleapis.com/v1beta/models/x:generateContent?key=AIza-SECRET failed';
    const result = toClientError(leaked);
    expect(result.status).toBe(500);
    expect(result.error).not.toContain('SECRET');
    expect(result.error).not.toContain('googleapis');
    expect(result.error).toBe('생성 중 서버 오류가 발생했습니다. 잠시 후 다시 시도해주세요.');
  });

  it('잘림, 빈 출력, 스트림 파싱 메시지는 사용자에게 그대로 보여준다', () => {
    const passthrough = [
      '생성된 코드가 너무 길어 잘렸습니다. 더 간단한 컴포넌트를 요청해주세요.',
      '생성된 코드가 비어 있습니다.',
      'Upstream stream parse error',
    ];
    for (const message of passthrough) {
      expect(toClientError(message).error).toBe(message);
    }
  });

  it('메시지 중간에 503/429 숫자가 우연히 들어 있어도 상태 코드로 매핑하지 않는다', () => {
    const result = toClientError('request to https://example.test/v1/x?key=abc503def failed');
    expect(result).toEqual({
      status: 500,
      error: '생성 중 서버 오류가 발생했습니다. 잠시 후 다시 시도해주세요.',
    });
  });

  it('429 상태가 담긴 Claude 스트림 에러도 429로 매핑한다', () => {
    expect(toClientError('Claude API error: 429 rate limited')).toMatchObject({ status: 429 });
  });
});
