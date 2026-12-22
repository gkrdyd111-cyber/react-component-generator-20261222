import { describe, it, expect, vi, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useLocalStorage } from './useLocalStorage';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('useLocalStorage', () => {
  it('저장된 값이 없으면 초기값을 반환한다', () => {
    const { result } = renderHook(() => useLocalStorage('k', 'init'));
    expect(result.current[0]).toBe('init');
  });

  it('저장된 값이 있으면 그 값을 반환한다', () => {
    localStorage.setItem('k', JSON.stringify('saved'));
    const { result } = renderHook(() => useLocalStorage('k', 'init'));
    expect(result.current[0]).toBe('saved');
  });

  it('값을 바꾸면 localStorage에 저장한다', () => {
    const { result } = renderHook(() => useLocalStorage('k', 'init'));
    act(() => result.current[1]('next'));
    expect(result.current[0]).toBe('next');
    expect(localStorage.getItem('k')).toBe(JSON.stringify('next'));
  });

  it('함수형 업데이트를 지원한다', () => {
    const { result } = renderHook(() => useLocalStorage<number[]>('k', [1]));
    act(() => result.current[1]((prev) => [...prev, 2]));
    expect(result.current[0]).toEqual([1, 2]);
    expect(JSON.parse(localStorage.getItem('k')!)).toEqual([1, 2]);
  });

  it('JSON이 깨져 있으면 초기값을 반환한다', () => {
    localStorage.setItem('k', '{not json');
    const { result } = renderHook(() => useLocalStorage('k', 'init'));
    expect(result.current[0]).toBe('init');
  });

  it('deserialize가 에러를 던지면(검증 실패) 초기값을 반환한다', () => {
    localStorage.setItem('k', JSON.stringify('bogus'));
    const { result } = renderHook(() =>
      useLocalStorage('k', 'google', {
        deserialize: (raw) => {
          const v = JSON.parse(raw);
          if (v !== 'google' && v !== 'anthropic') throw new Error('invalid');
          return v;
        },
      }),
    );
    expect(result.current[0]).toBe('google');
  });

  it('저장소가 가득 차 setItem이 실패해도 상태는 갱신하고 에러를 던지지 않는다', () => {
    const { result } = renderHook(() => useLocalStorage('k', 'init'));
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('quota', 'QuotaExceededError');
    });
    expect(() => act(() => result.current[1]('next'))).not.toThrow();
    expect(result.current[0]).toBe('next');
  });

  it('사용자 정의 serialize/deserialize로 Date를 복원한다', () => {
    const codec = {
      serialize: (v: { at: Date }) => JSON.stringify({ at: v.at.toISOString() }),
      deserialize: (raw: string) => ({ at: new Date(JSON.parse(raw).at) }),
    };
    const at = new Date('2026-01-02T03:04:05.000Z');
    const first = renderHook(() => useLocalStorage('k', { at: new Date(0) }, codec));
    act(() => first.result.current[1]({ at }));
    first.unmount();

    const second = renderHook(() => useLocalStorage('k', { at: new Date(0) }, codec));
    expect(second.result.current[0].at).toBeInstanceOf(Date);
    expect(second.result.current[0].at.getTime()).toBe(at.getTime());
  });
});
