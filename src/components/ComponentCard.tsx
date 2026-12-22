import { memo, useMemo, useState } from 'react';
import type { GeneratedComponent } from '../types';
import { LivePreview } from './LivePreview';
import { CodeView } from './CodeView';

interface ComponentCardProps {
  component: GeneratedComponent;
  onRemove: (id: string) => void;
  onRegenerate: (prompt: string) => void;
  isLoading: boolean;
  /** 생성 중에 보여주는 카드. 코드가 흘러 들어오는 동안 미리보기는 열 수 없다. */
  isStreaming?: boolean;
  defaultTab?: Tab;
}

type Tab = 'preview' | 'code';

function ComponentCardBase({
  component,
  onRemove,
  onRegenerate,
  isLoading,
  isStreaming = false,
  defaultTab = 'preview',
}: ComponentCardProps) {
  const [activeTab, setActiveTab] = useState<Tab>(defaultTab);
  const [previewKey, setPreviewKey] = useState(0);
  const createdAt = useMemo(
    () =>
      component.createdAt.toLocaleTimeString('ko-KR', {
        hour: '2-digit',
        minute: '2-digit',
      }),
    [component.createdAt],
  );

  return (
    <div className="win component-card">
      <div className="win-title">
        <span className="win-box" aria-hidden="true" />
        <h3>{isStreaming ? '실시간 생성 중' : `${createdAt}에 생성`}</h3>
      </div>
      <div className="card-header">
        <p className="card-prompt">{component.prompt}</p>
        <div className="card-actions">
          {!isStreaming && (
            <button
              className="btn btn-refresh"
              onClick={() => setPreviewKey((k) => k + 1)}
              title="미리보기 새로고침"
              aria-label="미리보기 새로고침"
            >
              ↻
            </button>
          )}
          <button
            className="btn btn-regenerate"
            onClick={() => onRegenerate(component.prompt)}
            disabled={isLoading}
          >
            {isLoading ? '생성 중...' : '재생성'}
          </button>
          {!isStreaming && (
            <button
              className="btn btn-remove"
              onClick={() => onRemove(component.id)}
            >
              삭제
            </button>
          )}
        </div>
      </div>
      <div className="card-tabs" role="tablist">
        <button
          role="tab"
          aria-selected={activeTab === 'preview'}
          className={`tab ${activeTab === 'preview' ? 'tab--active' : ''}`}
          onClick={() => setActiveTab('preview')}
          disabled={isStreaming}
        >
          미리보기
        </button>
        <button
          role="tab"
          aria-selected={activeTab === 'code'}
          className={`tab ${activeTab === 'code' ? 'tab--active' : ''}`}
          onClick={() => setActiveTab('code')}
        >
          코드
        </button>
      </div>
      <div className="card-content">
        {activeTab === 'preview' && !isStreaming ? (
          <LivePreview key={previewKey} code={component.code} />
        ) : (
          <CodeView code={component.code} isStreaming={isStreaming} />
        )}
      </div>
    </div>
  );
}

// 스트리밍 중 App이 delta마다 다시 그려져도, props가 같은 완료 카드는 다시 그리지 않는다.
export const ComponentCard = memo(ComponentCardBase);
