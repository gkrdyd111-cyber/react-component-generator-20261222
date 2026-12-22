import { useCallback } from 'react';
import { useLocalStorage } from './useLocalStorage';
import { STORAGE_KEYS } from '../utils/storageKeys';

export const MAX_HISTORY = 20;

function parseHistory(raw: string): string[] {
  const value: unknown = JSON.parse(raw);
  if (!Array.isArray(value) || !value.every((item) => typeof item === 'string')) {
    throw new Error('invalid prompt history');
  }
  return value;
}

export function usePromptHistory() {
  const [history, setHistory] = useLocalStorage<string[]>(STORAGE_KEYS.promptHistory, [], {
    deserialize: parseHistory,
  });

  const addPrompt = useCallback(
    (prompt: string) => {
      const trimmed = prompt.trim();
      if (!trimmed) return;
      setHistory((prev) => [trimmed, ...prev.filter((p) => p !== trimmed)].slice(0, MAX_HISTORY));
    },
    [setHistory],
  );

  const clearHistory = useCallback(() => setHistory([]), [setHistory]);

  return { history, addPrompt, clearHistory };
}
