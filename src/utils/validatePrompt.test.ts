import { describe, it, expect } from 'vitest';
import { MAX_PROMPT_LENGTH, validatePrompt } from './validatePrompt';

describe('validatePrompt', () => {
  it('최대 길이는 500자다', () => {
    expect(MAX_PROMPT_LENGTH).toBe(500);
  });

  it('500자 이하의 프롬프트는 유효하다', () => {
    expect(validatePrompt('a'.repeat(500))).toEqual({ valid: true, length: 500 });
  });

  it('501자 프롬프트는 길이 초과 오류를 반환한다', () => {
    expect(validatePrompt('a'.repeat(501))).toEqual({
      valid: false,
      length: 501,
      error: '프롬프트는 500자까지 입력할 수 있습니다. (현재 501자)',
    });
  });

  it('앞뒤 공백은 길이에 포함하지 않는다', () => {
    expect(validatePrompt(`  ${'a'.repeat(500)}  `)).toEqual({ valid: true, length: 500 });
  });

  it('빈 문자열은 유효하고 길이는 0이다', () => {
    expect(validatePrompt('')).toEqual({ valid: true, length: 0 });
  });

  it('한글도 글자 수로 센다', () => {
    expect(validatePrompt('가'.repeat(501)).valid).toBe(false);
  });
});
