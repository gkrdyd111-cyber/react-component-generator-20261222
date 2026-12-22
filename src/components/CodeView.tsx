import { useEffect, useRef, useState } from 'react';

interface CodeViewProps {
  code: string;
  /** 스트리밍 중이면 커서를 표시한다. 사용자가 맨 아래에 있을 때만 새 코드를 따라 내려간다. */
  isStreaming?: boolean;
}

// 맨 아래에서 이 픽셀 이내면 "따라가는 중"으로 본다.
const STICK_THRESHOLD_PX = 24;

export function CodeView({ code, isStreaming = false }: CodeViewProps) {
  const [copied, setCopied] = useState(false);
  const blockRef = useRef<HTMLPreElement>(null);
  const stickToBottomRef = useRef(true);

  const handleScroll = () => {
    const el = blockRef.current;
    if (!el) return;
    stickToBottomRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < STICK_THRESHOLD_PX;
  };

  useEffect(() => {
    const el = blockRef.current;
    if (isStreaming && el && stickToBottomRef.current) {
      el.scrollTop = el.scrollHeight;
    }
  }, [code, isStreaming]);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="code-panel">
      <div className="panel-header">
        <h3>{isStreaming ? '코드 (생성 중)' : '코드'}</h3>
        <button className="btn btn-copy" onClick={handleCopy}>
          {copied ? '복사됨!' : '복사'}
        </button>
      </div>
      <pre
        className={`code-block ${isStreaming ? 'code-block--streaming' : ''}`}
        ref={blockRef}
        onScroll={handleScroll}
      >
        <code>{code}</code>
        {isStreaming && <span className="stream-cursor" aria-hidden="true">▌</span>}
      </pre>
    </div>
  );
}
