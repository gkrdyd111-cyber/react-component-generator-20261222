import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { CodeView } from './CodeView';

// jsdom은 레이아웃을 계산하지 않으므로 스크롤 관련 수치를 직접 주입한다.
function fakeLayout(el: HTMLElement, scrollHeight: number, clientHeight: number, scrollTop: number) {
  let top = scrollTop;
  Object.defineProperty(el, 'scrollHeight', { configurable: true, get: () => scrollHeight });
  Object.defineProperty(el, 'clientHeight', { configurable: true, get: () => clientHeight });
  Object.defineProperty(el, 'scrollTop', {
    configurable: true,
    get: () => top,
    set: (value: number) => {
      top = value;
    },
  });
}

describe('CodeView 스트리밍 표시', () => {
  it('스트리밍 중에는 제목을 바꾸고 커서를 보여준다', () => {
    const { container } = render(<CodeView code="const A" isStreaming />);
    expect(screen.getByRole('heading', { name: '코드 (생성 중)' })).toBeInTheDocument();
    expect(container.querySelector('.stream-cursor')).not.toBeNull();
  });

  it('완료된 코드는 일반 제목을 쓰고 커서를 보여주지 않는다', () => {
    const { container } = render(<CodeView code="const A" />);
    expect(screen.getByRole('heading', { name: '코드' })).toBeInTheDocument();
    expect(container.querySelector('.stream-cursor')).toBeNull();
  });

  it('사용자가 위를 읽는 중이면 새 코드가 와도 스크롤을 강제하지 않는다', () => {
    const { container, rerender } = render(<CodeView code="a" isStreaming />);
    const pre = container.querySelector('pre') as HTMLElement;
    fakeLayout(pre, 1000, 100, 0);
    fireEvent.scroll(pre);

    rerender(<CodeView code="ab" isStreaming />);
    expect(pre.scrollTop).toBe(0);
  });

  it('맨 아래에 있으면 새 코드가 올 때 따라서 내려간다', () => {
    const { container, rerender } = render(<CodeView code="a" isStreaming />);
    const pre = container.querySelector('pre') as HTMLElement;
    fakeLayout(pre, 1000, 100, 900);
    fireEvent.scroll(pre);

    rerender(<CodeView code="abc" isStreaming />);
    expect(pre.scrollTop).toBe(1000);
  });
});
