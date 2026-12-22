import { useState, useCallback } from 'react';
import type { GeneratedComponent, Provider } from '../types';
import { useLocalStorage } from './useLocalStorage';
import { STORAGE_KEYS } from '../utils/storageKeys';
import { consumeSSE, parseStreamEvent } from '../utils/streamEvents';

// Date는 JSON으로 그대로 복원되지 않으므로 ISO 문자열로 저장하고 불러올 때 되돌린다.
const componentsCodec = {
  serialize: (components: GeneratedComponent[]) =>
    JSON.stringify(components.map((c) => ({ ...c, createdAt: c.createdAt.toISOString() }))),
  deserialize: (raw: string): GeneratedComponent[] => {
    const items: unknown = JSON.parse(raw);
    if (!Array.isArray(items)) throw new Error('invalid components');
    return items.map((item) => {
      const { id, prompt, code, createdAt } = item ?? {};
      const date = new Date(createdAt);
      if (
        typeof id !== 'string' ||
        typeof prompt !== 'string' ||
        typeof code !== 'string' ||
        Number.isNaN(date.getTime())
      ) {
        throw new Error('invalid component');
      }
      return { id, prompt, code, createdAt: date };
    });
  },
};

interface UseComponentGeneratorReturn {
  components: GeneratedComponent[];
  isLoading: boolean;
  error: string | null;
  /** 생성 중인 프롬프트와 LLM이 지금까지 보낸 코드 조각. 생성이 끝나면 비워진다. */
  streamingPrompt: string;
  streamingCode: string;
  generate: (prompt: string, apiKey: string | undefined, provider: Provider) => Promise<void>;
  removeComponent: (id: string) => void;
  clearAll: () => void;
}

export function useComponentGenerator(): UseComponentGeneratorReturn {
  const [components, setComponents] = useLocalStorage<GeneratedComponent[]>(
    STORAGE_KEYS.components,
    [],
    componentsCodec,
  );
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [streamingPrompt, setStreamingPrompt] = useState('');
  const [streamingCode, setStreamingCode] = useState('');

  const generate = useCallback(async (prompt: string, apiKey: string | undefined, provider: Provider) => {
    setIsLoading(true);
    setError(null);
    setStreamingPrompt(prompt);
    setStreamingCode('');

    try {
      const res = await fetch('/api/generate/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt, ...(apiKey && { apiKey }), provider }),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || 'Failed to generate component');
      }

      if (!res.body) {
        throw new Error('생성 응답을 읽을 수 없습니다.');
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let finalCode: string | null = null;

      try {
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const result = consumeSSE(buffer);
          buffer = result.rest;

          for (const payload of result.payloads) {
            const event = parseStreamEvent(payload);
            if (!event) continue;
            if (event.type === 'delta') setStreamingCode((prev) => prev + event.text);
            if (event.type === 'reset') setStreamingCode('');
            if (event.type === 'done') finalCode = event.code;
            if (event.type === 'error') throw new Error(event.error);
          }
        }
      } finally {
        // 에러로 중간에 빠져나와도 연결을 정리한다. 이미 끝난 스트림이면 no-op이다.
        reader.cancel().catch(() => {});
      }

      if (finalCode === null) {
        throw new Error('생성이 중간에 끊겼습니다.');
      }

      const newComponent: GeneratedComponent = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        prompt,
        code: finalCode,
        createdAt: new Date(),
      };

      setComponents((prev) => [newComponent, ...prev]);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unknown error';
      setError(message);
    } finally {
      setIsLoading(false);
      setStreamingCode('');
      setStreamingPrompt('');
    }
  }, [setComponents]);

  const removeComponent = useCallback((id: string) => {
    setComponents((prev) => prev.filter((c) => c.id !== id));
  }, [setComponents]);

  const clearAll = useCallback(() => {
    setComponents([]);
  }, [setComponents]);

  return {
    components,
    isLoading,
    error,
    streamingPrompt,
    streamingCode,
    generate,
    removeComponent,
    clearAll,
  };
}
