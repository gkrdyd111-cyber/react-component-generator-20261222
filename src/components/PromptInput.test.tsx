import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PromptInput } from './PromptInput';

describe('PromptInput', () => {
  it('프롬프트가 비어 있으면 생성 버튼이 비활성이다', () => {
    render(<PromptInput onGenerate={vi.fn()} isLoading={false} />);
    expect(screen.getByRole('button', { name: '컴포넌트 생성' })).toBeDisabled();
  });

  it('입력하면 버튼이 활성화되고 클릭 시 입력값으로 onGenerate가 호출된다', async () => {
    const onGenerate = vi.fn();
    const user = userEvent.setup();
    render(<PromptInput onGenerate={onGenerate} isLoading={false} />);

    await user.type(screen.getByRole('textbox'), '프로필 카드');
    const submit = screen.getByRole('button', { name: '컴포넌트 생성' });
    expect(submit).toBeEnabled();

    await user.click(submit);
    expect(onGenerate).toHaveBeenCalledWith('프로필 카드');
  });

  it('로딩 중에는 생성 버튼이 비활성이고 "생성 중..." 을 보여준다', () => {
    render(<PromptInput onGenerate={vi.fn()} isLoading={true} />);
    expect(screen.getByRole('button', { name: '생성 중...' })).toBeDisabled();
  });

  it('입력한 글자 수를 "현재/500" 형태로 보여준다', async () => {
    const user = userEvent.setup();
    render(<PromptInput onGenerate={vi.fn()} isLoading={false} />);

    expect(screen.getByText('0 / 500')).toBeInTheDocument();
    await user.type(screen.getByRole('textbox'), '카드');
    expect(screen.getByText('2 / 500')).toBeInTheDocument();
  });

  it('500자를 넘기면 오류를 보여주고 생성 버튼을 비활성화한다', () => {
    render(<PromptInput onGenerate={vi.fn()} isLoading={false} />);

    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'a'.repeat(501) } });

    expect(screen.getByRole('alert')).toHaveTextContent(
      '프롬프트는 500자까지 입력할 수 있습니다. (현재 501자)',
    );
    expect(screen.getByRole('button', { name: '컴포넌트 생성' })).toBeDisabled();
  });

  it('500자를 넘긴 상태에서 Ctrl+Enter를 눌러도 onGenerate가 호출되지 않는다', () => {
    const onGenerate = vi.fn();
    render(<PromptInput onGenerate={onGenerate} isLoading={false} />);
    const textbox = screen.getByRole('textbox');

    fireEvent.change(textbox, { target: { value: 'a'.repeat(501) } });
    fireEvent.keyDown(textbox, { key: 'Enter', ctrlKey: true });

    expect(onGenerate).not.toHaveBeenCalled();
  });

  it('500자 이하로 줄이면 오류가 사라지고 생성할 수 있다', () => {
    render(<PromptInput onGenerate={vi.fn()} isLoading={false} />);
    const textbox = screen.getByRole('textbox');

    fireEvent.change(textbox, { target: { value: 'a'.repeat(501) } });
    fireEvent.change(textbox, { target: { value: 'a'.repeat(500) } });

    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: '컴포넌트 생성' })).toBeEnabled();
  });

  describe('프롬프트 히스토리', () => {
    it('기록이 없으면 최근 프롬프트 영역을 보여주지 않는다', () => {
      render(<PromptInput onGenerate={vi.fn()} isLoading={false} />);
      expect(screen.queryByText('최근 프롬프트')).not.toBeInTheDocument();
    });

    it('제출한 프롬프트가 최근 프롬프트 목록에 나타난다', async () => {
      const user = userEvent.setup();
      render(<PromptInput onGenerate={vi.fn()} isLoading={false} />);

      await user.type(screen.getByRole('textbox'), '로그인 폼');
      await user.click(screen.getByRole('button', { name: '컴포넌트 생성' }));

      expect(screen.getByText('최근 프롬프트')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: '로그인 폼' })).toBeInTheDocument();
    });

    it('기록 항목을 클릭하면 입력창에 채워진다', async () => {
      localStorage.setItem('rcg:promptHistory', JSON.stringify(['이전 프롬프트']));
      const user = userEvent.setup();
      render(<PromptInput onGenerate={vi.fn()} isLoading={false} />);

      await user.click(screen.getByRole('button', { name: '이전 프롬프트' }));

      expect(screen.getByRole('textbox')).toHaveValue('이전 프롬프트');
    });

    it('다시 마운트해도 기록이 유지된다', async () => {
      const user = userEvent.setup();
      const first = render(<PromptInput onGenerate={vi.fn()} isLoading={false} />);
      await user.type(screen.getByRole('textbox'), '유지될 프롬프트');
      await user.click(screen.getByRole('button', { name: '컴포넌트 생성' }));
      first.unmount();

      render(<PromptInput onGenerate={vi.fn()} isLoading={false} />);
      expect(screen.getByRole('button', { name: '유지될 프롬프트' })).toBeInTheDocument();
    });

    it('기록 삭제를 누르면 목록이 사라진다', async () => {
      localStorage.setItem('rcg:promptHistory', JSON.stringify(['지울 프롬프트']));
      const user = userEvent.setup();
      render(<PromptInput onGenerate={vi.fn()} isLoading={false} />);

      await user.click(screen.getByRole('button', { name: '기록 삭제' }));

      expect(screen.queryByRole('button', { name: '지울 프롬프트' })).not.toBeInTheDocument();
      expect(screen.queryByText('최근 프롬프트')).not.toBeInTheDocument();
    });

    it('500자 초과로 제출이 막힌 프롬프트는 기록에 남지 않는다', () => {
      render(<PromptInput onGenerate={vi.fn()} isLoading={false} />);
      const textbox = screen.getByRole('textbox');

      fireEvent.change(textbox, { target: { value: 'a'.repeat(501) } });
      fireEvent.keyDown(textbox, { key: 'Enter', ctrlKey: true });

      expect(screen.queryByText('최근 프롬프트')).not.toBeInTheDocument();
    });
  });
});
