import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from './App';

beforeEach(() => {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ envKeys: { anthropic: false, google: false } }),
    }),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const providerSelect = () => screen.getByLabelText('AI 제공자');
const keyInput = () => screen.getByLabelText('API 키');

describe('App 설정 저장', () => {
  it('저장된 Provider를 복원한다', () => {
    localStorage.setItem('rcg:provider', JSON.stringify('anthropic'));
    render(<App />);
    expect(providerSelect()).toHaveValue('anthropic');
  });

  it('Provider를 바꾸면 새로 마운트해도 유지된다', async () => {
    const user = userEvent.setup();
    const first = render(<App />);
    await user.selectOptions(providerSelect(), 'anthropic');
    first.unmount();

    render(<App />);
    expect(providerSelect()).toHaveValue('anthropic');
  });

  it('저장된 Provider 값이 올바르지 않으면 기본값(google)을 쓴다', () => {
    localStorage.setItem('rcg:provider', JSON.stringify('openai'));
    render(<App />);
    expect(providerSelect()).toHaveValue('google');
  });

  it('입력한 API 키가 새로 마운트해도 유지된다', async () => {
    const user = userEvent.setup();
    const first = render(<App />);
    await user.type(keyInput(), 'AIza-test-key');
    first.unmount();

    render(<App />);
    expect(keyInput()).toHaveValue('AIza-test-key');
  });

  it('API 키는 Provider별로 따로 저장되고 전환해도 보존된다', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.type(keyInput(), 'google-key');
    await user.selectOptions(providerSelect(), 'anthropic');
    expect(keyInput()).toHaveValue('');

    await user.type(keyInput(), 'anthropic-key');
    await user.selectOptions(providerSelect(), 'google');
    expect(keyInput()).toHaveValue('google-key');

    await user.selectOptions(providerSelect(), 'anthropic');
    expect(keyInput()).toHaveValue('anthropic-key');
  });

  it('저장된 API 키 데이터 형식이 잘못되면 빈 키로 시작한다', () => {
    localStorage.setItem('rcg:apiKeys', JSON.stringify(['not', 'an', 'object']));
    render(<App />);
    expect(keyInput()).toHaveValue('');
  });
});

describe('App 스트리밍 전환', () => {
  it('생성 중에는 코드 탭의 실시간 카드를 보이고, 완료되면 미리보기 탭의 카드로 바뀐다', async () => {
    const user = userEvent.setup();
    let controller!: ReadableStreamDefaultController<Uint8Array>;
    const body = new ReadableStream<Uint8Array>({
      start(c) {
        controller = c;
      },
    });
    const enc = new TextEncoder();
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (url === '/api/config') {
          return { ok: true, json: async () => ({ envKeys: { anthropic: true, google: true } }) };
        }
        return { ok: true, body };
      }),
    );

    render(<App />);
    await user.type(
      screen.getByPlaceholderText(/예: 고객 목록/),
      '검색 필터 바',
    );
    await user.click(screen.getByRole('button', { name: '컴포넌트 생성' }));

    controller.enqueue(enc.encode('data: {"type":"delta","text":"const A"}\n\n'));
    await waitFor(() =>
      expect(screen.getByRole('heading', { name: '실시간 생성 중' })).toBeInTheDocument(),
    );
    expect(screen.getByRole('tab', { name: '코드' })).toHaveAttribute('aria-selected', 'true');

    controller.enqueue(enc.encode('data: {"type":"done","code":"render(<b />);"}\n\n'));
    controller.close();

    await waitFor(() =>
      expect(screen.queryByRole('heading', { name: '실시간 생성 중' })).not.toBeInTheDocument(),
    );
    expect(screen.getByRole('tab', { name: '미리보기' })).toHaveAttribute('aria-selected', 'true');
  });
});
