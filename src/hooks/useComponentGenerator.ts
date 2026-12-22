import { useState, useCallback } from 'react';
import type { GeneratedComponent, Provider } from '../types';
import { useLocalStorage } from './useLocalStorage';
import { STORAGE_KEYS } from '../utils/storageKeys';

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

  const generate = useCallback(async (prompt: string, apiKey: string | undefined, provider: Provider) => {
    setIsLoading(true);
    setError(null);

    try {
      const res = await fetch('/api/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt, ...(apiKey && { apiKey }), provider }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || 'Failed to generate component');
      }

      const newComponent: GeneratedComponent = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        prompt,
        code: data.code,
        createdAt: new Date(),
      };

      setComponents((prev) => [newComponent, ...prev]);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unknown error';
      setError(message);
    } finally {
      setIsLoading(false);
    }
  }, [setComponents]);

  const removeComponent = useCallback((id: string) => {
    setComponents((prev) => prev.filter((c) => c.id !== id));
  }, [setComponents]);

  const clearAll = useCallback(() => {
    setComponents([]);
  }, [setComponents]);

  return { components, isLoading, error, generate, removeComponent, clearAll };
}
