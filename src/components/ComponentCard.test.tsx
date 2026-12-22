import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ComponentCard } from './ComponentCard';

const COMPONENT = {
  id: 'pending',
  prompt: '버튼',
  code: 'const A = () => <b />;',
  createdAt: new Date('2026-01-02T03:04:05.000Z'),
};

describe('ComponentCard 탭', () => {
  it('defaultTab이 code면 처음부터 코드 탭이 선택된다', () => {
    render(
      <ComponentCard
        component={COMPONENT}
        onRemove={vi.fn()}
        onRegenerate={vi.fn()}
        isLoading={false}
        defaultTab="code"
      />,
    );
    expect(screen.getByRole('tab', { name: '코드' })).toHaveAttribute('aria-selected', 'true');
  });

  it('스트리밍 중에는 미리보기 탭을 비활성화한다', () => {
    render(
      <ComponentCard
        component={COMPONENT}
        onRemove={vi.fn()}
        onRegenerate={vi.fn()}
        isLoading={true}
        isStreaming={true}
        defaultTab="code"
      />,
    );
    expect(screen.getByRole('tab', { name: '미리보기' })).toBeDisabled();
  });

  it('스트리밍 중에는 삭제와 새로고침 버튼을 숨기고 제목을 바꾼다', () => {
    render(
      <ComponentCard
        component={COMPONENT}
        onRemove={vi.fn()}
        onRegenerate={vi.fn()}
        isLoading={true}
        isStreaming={true}
        defaultTab="code"
      />,
    );
    expect(screen.queryByRole('button', { name: '삭제' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '미리보기 새로고침' })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: '실시간 생성 중' })).toBeInTheDocument();
  });

  it('완료된 카드는 삭제와 새로고침 버튼을 보여준다', () => {
    render(
      <ComponentCard
        component={COMPONENT}
        onRemove={vi.fn()}
        onRegenerate={vi.fn()}
        isLoading={false}
      />,
    );
    expect(screen.getByRole('button', { name: '삭제' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '미리보기 새로고침' })).toBeInTheDocument();
  });
});
