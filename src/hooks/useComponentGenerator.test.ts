import { describe, it, expect, vi, afterEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';
import { useComponentGenerator } from './useComponentGenerator';

const STORED = [
  {
    id: 'a',
    prompt: '저장된 카드',
    code: 'render(<div />)',
    createdAt: '2026-01-02T03:04:05.000Z',
  },
];

afterEach(() => {
  vi.unstubAllGlobals();
});

function mockGenerateOk(code = 'render(<b />)') {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue({ ok: true, json: async () => ({ code }) }),
  );
}

describe('useComponentGenerator 저장', () => {
  it('저장된 컴포넌트를 복원하고 createdAt을 Date로 되돌린다', () => {
    localStorage.setItem('rcg:components', JSON.stringify(STORED));
    const { result } = renderHook(() => useComponentGenerator());

    expect(result.current.components).toHaveLength(1);
    expect(result.current.components[0].prompt).toBe('저장된 카드');
    expect(result.current.components[0].createdAt).toBeInstanceOf(Date);
    expect(result.current.components[0].createdAt.toISOString()).toBe('2026-01-02T03:04:05.000Z');
  });

  it('생성한 컴포넌트가 저장되어 다시 마운트해도 남아 있다', async () => {
    mockGenerateOk('render(<b />)');
    const first = renderHook(() => useComponentGenerator());
    await act(() => first.result.current.generate('굵은 글씨', undefined, 'google'));
    await waitFor(() => expect(first.result.current.components).toHaveLength(1));
    first.unmount();

    const second = renderHook(() => useComponentGenerator());
    expect(second.result.current.components).toHaveLength(1);
    expect(second.result.current.components[0].code).toBe('render(<b />)');
  });

  it('삭제한 컴포넌트는 다시 마운트해도 나타나지 않는다', () => {
    localStorage.setItem('rcg:components', JSON.stringify(STORED));
    const first = renderHook(() => useComponentGenerator());
    expect(first.result.current.components).toHaveLength(1);
    act(() => first.result.current.removeComponent('a'));
    first.unmount();

    const second = renderHook(() => useComponentGenerator());
    expect(second.result.current.components).toEqual([]);
  });

  it('전체 삭제도 저장소에 반영된다', () => {
    localStorage.setItem('rcg:components', JSON.stringify(STORED));
    const first = renderHook(() => useComponentGenerator());
    expect(first.result.current.components).toHaveLength(1);
    act(() => first.result.current.clearAll());
    first.unmount();

    const second = renderHook(() => useComponentGenerator());
    expect(second.result.current.components).toEqual([]);
  });

  it('저장된 데이터 형식이 잘못되면 빈 목록으로 시작한다', () => {
    localStorage.setItem('rcg:components', JSON.stringify([{ id: 1, prompt: null }]));
    const { result } = renderHook(() => useComponentGenerator());
    expect(result.current.components).toEqual([]);
  });

  it('createdAt이 올바른 날짜가 아니면 빈 목록으로 시작한다', () => {
    localStorage.setItem(
      'rcg:components',
      JSON.stringify([{ ...STORED[0], createdAt: 'not a date' }]),
    );
    const { result } = renderHook(() => useComponentGenerator());
    expect(result.current.components).toEqual([]);
  });
});
