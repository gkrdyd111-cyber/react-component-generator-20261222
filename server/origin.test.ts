import { describe, it, expect } from 'vitest';
import { isAllowedOrigin } from './origin';

describe('isAllowedOrigin', () => {
  it('Origin 헤더가 없는 요청(curl 등 non-browser)은 허용한다', () => {
    expect(isAllowedOrigin(null)).toBe(true);
  });

  it('Vite 개발 서버 origin은 허용한다', () => {
    expect(isAllowedOrigin('http://localhost:5173')).toBe(true);
    expect(isAllowedOrigin('http://127.0.0.1:5173')).toBe(true);
  });

  it('외부 웹페이지 origin은 거부한다', () => {
    expect(isAllowedOrigin('https://evil.example')).toBe(false);
  });

  it('허용 origin을 접두사로 흉내 낸 값은 거부한다', () => {
    expect(isAllowedOrigin('http://localhost:5173.evil.example')).toBe(false);
    expect(isAllowedOrigin('http://localhost:5173@evil.example')).toBe(false);
  });
});
