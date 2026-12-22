import { useState, useEffect, useCallback } from 'react';
import { PromptInput } from './components/PromptInput';
import { ComponentCard } from './components/ComponentCard';
import { useComponentGenerator } from './hooks/useComponentGenerator';
import { useLocalStorage } from './hooks/useLocalStorage';
import { EMPTY_API_KEYS, parseApiKeys, parseProvider } from './utils/storageParsers';
import type { ApiKeys } from './utils/storageParsers';
import { STORAGE_KEYS } from './utils/storageKeys';
import type { Provider } from './types';
import './App.css';

const PROVIDER_CONFIG = {
  anthropic: { label: 'Anthropic', placeholder: 'sk-ant-...' },
  google: { label: 'Google', placeholder: 'AIza...' },
} as const;

function App() {
  const [apiKeys, setApiKeys] = useLocalStorage<ApiKeys>(STORAGE_KEYS.apiKeys, EMPTY_API_KEYS, {
    deserialize: parseApiKeys,
  });
  const [showKey, setShowKey] = useState(false);
  const [provider, setProvider] = useLocalStorage<Provider>(STORAGE_KEYS.provider, 'google', {
    deserialize: parseProvider,
  });
  // API 키는 Provider별로 따로 보관해, 전환해도 서로 덮어쓰지 않는다.
  const apiKey = apiKeys[provider];
  const setApiKey = (key: string) => setApiKeys((prev) => ({ ...prev, [provider]: key }));
  const [envKeys, setEnvKeys] = useState<Record<Provider, boolean>>({
    anthropic: false,
    google: false,
  });
  const {
    components,
    isLoading,
    error,
    streamingPrompt,
    streamingCode,
    generate,
    removeComponent,
    clearAll,
  } = useComponentGenerator();

  useEffect(() => {
    fetch('/api/config')
      .then((res) => res.json())
      .then((data) => setEnvKeys(data.envKeys))
      .catch(() => {});
  }, []);

  const hasEnvKey = envKeys[provider];

  // 카드에 내려가는 콜백이므로 안정된 참조를 유지해 memo가 동작하게 한다.
  const handleGenerate = useCallback(
    (prompt: string) => {
      if (!apiKey.trim() && !hasEnvKey) {
        alert(`${PROVIDER_CONFIG[provider].label} API 키를 입력하거나 .env에 설정해주세요.`);
        return;
      }
      generate(prompt, apiKey || undefined, provider);
    },
    [apiKey, hasEnvKey, provider, generate],
  );

  const handleProviderChange = (newProvider: Provider) => {
    setProvider(newProvider);
  };

  const activeProvider = PROVIDER_CONFIG[provider].label;

  return (
    <div className="app">
      <header className="app-header">
        <div className="menubar">
          <div className="brand">
            <span className="brand-mark" aria-hidden="true">RC</span>
            <span className="brand-name">React 컴포넌트 생성기</span>
          </div>
          <div className="header-meta" aria-label="현재 작업 상태">
            <span>
              모델 <strong>{activeProvider}</strong>
            </span>
            <span>
              생성됨 <strong>{components.length}개</strong>
            </span>
          </div>
        </div>
        <div className="hero">
          <h1>프롬프트로 만드는 UI 워크벤치</h1>
          <p>만들고 싶은 화면을 글로 적으세요. React 컴포넌트가 바로 미리보기와 코드로 나옵니다.</p>
        </div>
      </header>

      <main className="workspace">
        <section className="win composer-panel" aria-label="컴포넌트 생성">
          <PromptInput onGenerate={handleGenerate} isLoading={isLoading} />
        </section>

        <aside className="win settings-panel" aria-label="실행 설정">
          <div className="win-title">
            <span className="win-box" aria-hidden="true" />
            <h2>실행 설정</h2>
          </div>
          <div className="win-body">
            <div className="field">
              <label htmlFor="provider">AI 제공자</label>
              <select
                id="provider"
                value={provider}
                onChange={(e) => handleProviderChange(e.target.value as Provider)}
              >
                {Object.entries(PROVIDER_CONFIG).map(([key, { label }]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="api-key">API 키</label>
              <div className="api-key-field">
                <input
                  id="api-key"
                  type={showKey ? 'text' : 'password'}
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  placeholder={
                    hasEnvKey
                      ? '서버 키 사용 중 (직접 입력으로 덮어쓰기 가능)'
                      : PROVIDER_CONFIG[provider].placeholder
                  }
                />
                <button
                  className="btn btn-toggle-key"
                  onClick={() => setShowKey(!showKey)}
                  type="button"
                >
                  {showKey ? '숨기기' : '보기'}
                </button>
              </div>
              <p className={`key-status ${hasEnvKey ? 'key-status--ready' : ''}`}>
                {hasEnvKey ? '.env 키가 연결되어 있습니다.' : '직접 입력하거나 서버 환경변수를 설정하세요.'}
              </p>
            </div>
          </div>
        </aside>
      </main>

      {error && (
        <div className="error-banner" role="alert">
          <span className="error-icon" aria-hidden="true">!</span>
          <p>{error}</p>
        </div>
      )}

      <section className="win results-section" aria-label="생성된 컴포넌트">
        <div className="win-title">
          <span className="win-box" aria-hidden="true" />
          <h2>생성된 컴포넌트</h2>
        </div>
        <div className="win-body results-body">
          {components.length > 0 && (
            <div className="results-header">
              <span>{components.length}개의 컴포넌트</span>
              <button className="btn btn-clear" onClick={clearAll}>
                전체 삭제
              </button>
            </div>
          )}

          {components.length === 0 && !isLoading && (
            <div className="empty-state">
              <div className="empty-preview" aria-hidden="true">
                <div className="empty-window">
                  <span />
                  <span />
                  <span />
                </div>
                <div className="empty-canvas">
                  <div className="empty-card empty-card--primary" />
                  <div className="empty-card" />
                  <div className="empty-card empty-card--wide" />
                </div>
              </div>
              <div className="empty-copy">
                <h2>새 컴포넌트를 생성해보세요.</h2>
                <p>위 입력창에 원하는 UI를 적고 생성 버튼을 누르면 여기에 창으로 쌓입니다.</p>
              </div>
            </div>
          )}

          {isLoading && !streamingCode && (
            <div className="loading-card" role="status">
              <p>컴포넌트를 생성하고 있습니다...</p>
              <div className="loading-bar" aria-hidden="true" />
            </div>
          )}

          <div className="results-grid">
            {isLoading && streamingCode && (
              <ComponentCard
                key="streaming"
                component={{
                  id: 'streaming',
                  prompt: streamingPrompt,
                  code: streamingCode,
                  createdAt: new Date(),
                }}
                onRemove={() => {}}
                onRegenerate={handleGenerate}
                isLoading={isLoading}
                isStreaming
                defaultTab="code"
              />
            )}
            {components.map((component) => (
              <ComponentCard
                key={component.id}
                component={component}
                onRemove={removeComponent}
                onRegenerate={handleGenerate}
                isLoading={isLoading}
              />
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}

export default App;
