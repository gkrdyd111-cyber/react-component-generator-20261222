import { describe, it, expect } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { usePromptHistory, MAX_HISTORY } from './usePromptHistory';

describe('usePromptHistory', () => {
  it('처음에는 비어 있다', () => {
    const { result } = renderHook(() => usePromptHistory());
    expect(result.current.history).toEqual([]);
  });

  it('추가한 프롬프트가 최신 순으로 쌓인다', () => {
    const { result } = renderHook(() => usePromptHistory());
    act(() => result.current.addPrompt('첫번째'));
    act(() => result.current.addPrompt('두번째'));
    expect(result.current.history).toEqual(['두번째', '첫번째']);
  });

  it('같은 프롬프트를 다시 추가하면 중복 없이 맨 앞으로 올라온다', () => {
    const { result } = renderHook(() => usePromptHistory());
    act(() => result.current.addPrompt('A'));
    act(() => result.current.addPrompt('B'));
    act(() => result.current.addPrompt('A'));
    expect(result.current.history).toEqual(['A', 'B']);
  });

  it('공백뿐인 프롬프트는 무시하고 앞뒤 공백은 제거해 저장한다', () => {
    const { result } = renderHook(() => usePromptHistory());
    act(() => result.current.addPrompt('   '));
    act(() => result.current.addPrompt('  카드  '));
    expect(result.current.history).toEqual(['카드']);
  });

  it('최대 개수를 넘으면 가장 오래된 것부터 버린다', () => {
    const { result } = renderHook(() => usePromptHistory());
    for (let i = 0; i < MAX_HISTORY + 5; i++) {
      act(() => result.current.addPrompt(`p${i}`));
    }
    expect(result.current.history).toHaveLength(MAX_HISTORY);
    expect(result.current.history[0]).toBe(`p${MAX_HISTORY + 4}`);
    expect(result.current.history).not.toContain('p0');
  });

  it('clearHistory가 전체를 지운다', () => {
    const { result } = renderHook(() => usePromptHistory());
    act(() => result.current.addPrompt('A'));
    act(() => result.current.clearHistory());
    expect(result.current.history).toEqual([]);
  });

  it('다시 마운트해도 기록이 유지된다', () => {
    const first = renderHook(() => usePromptHistory());
    act(() => first.result.current.addPrompt('유지'));
    first.unmount();

    const second = renderHook(() => usePromptHistory());
    expect(second.result.current.history).toEqual(['유지']);
  });

  it('저장된 값이 문자열 배열이 아니면 빈 기록으로 시작한다', () => {
    localStorage.setItem('rcg:promptHistory', JSON.stringify({ a: 1 }));
    const { result } = renderHook(() => usePromptHistory());
    expect(result.current.history).toEqual([]);
  });
});
