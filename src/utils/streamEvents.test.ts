import { describe, it, expect } from 'vitest';
import { consumeSSE, parseStreamEvent } from './streamEvents';

describe('consumeSSE (클라이언트)', () => {
  it('완성된 data 줄만 꺼내고 미완성 부분은 rest로 남긴다', () => {
    const result = consumeSSE('data: {"type":"reset"}\n\ndata: {"ty');
    expect(result.payloads).toEqual(['{"type":"reset"}']);
    expect(result.rest).toBe('data: {"ty');
  });

  it('CRLF 줄바꿈도 처리한다', () => {
    const result = consumeSSE('data: x\r\n\r\n');
    expect(result.payloads).toEqual(['x']);
    expect(result.rest).toBe('');
  });

  it('끝에 줄바꿈이 없는 마지막 줄은 rest에 남긴다', () => {
    const result = consumeSSE('data: x\n\ndata: y');
    expect(result.payloads).toEqual(['x']);
    expect(result.rest).toBe('data: y');
  });
});

describe('parseStreamEvent', () => {
  it('delta 이벤트의 text를 꺼낸다', () => {
    expect(parseStreamEvent('{"type":"delta","text":"const"}')).toEqual({
      type: 'delta',
      text: 'const',
    });
  });

  it('reset 이벤트를 해석한다', () => {
    expect(parseStreamEvent('{"type":"reset"}')).toEqual({ type: 'reset' });
  });

  it('done 이벤트의 code를 꺼낸다', () => {
    expect(parseStreamEvent('{"type":"done","code":"render(<b />)"}')).toEqual({
      type: 'done',
      code: 'render(<b />)',
    });
  });

  it('error 이벤트의 메시지를 꺼낸다', () => {
    expect(parseStreamEvent('{"type":"error","error":"boom"}')).toEqual({
      type: 'error',
      error: 'boom',
    });
  });

  it('알 수 없는 타입이나 잘못된 JSON은 null을 돌려준다', () => {
    expect(parseStreamEvent('{"type":"unknown"}')).toBeNull();
    expect(parseStreamEvent('not json')).toBeNull();
  });

  it('delta의 text가 문자열이 아니면 null을 돌려준다', () => {
    expect(parseStreamEvent('{"type":"delta","text":42}')).toBeNull();
  });

  it('done의 code가 문자열이 아니면 null을 돌려준다', () => {
    expect(parseStreamEvent('{"type":"done","code":{}}')).toBeNull();
  });
});
