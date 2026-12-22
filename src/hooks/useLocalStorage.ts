import { useEffect, useState } from 'react';
import type { Dispatch, SetStateAction } from 'react';

export interface StorageCodec<T> {
  serialize?: (value: T) => string;
  deserialize?: (raw: string) => T;
}

/**
 * useState처럼 쓰되 값을 localStorage에 유지한다.
 * 읽기 실패(깨진 JSON, 검증 실패)는 초기값으로, 쓰기 실패(용량 초과, 접근 차단)는 메모리 상태만 유지한다.
 * Date처럼 JSON으로 복원되지 않는 값은 codec으로 직렬화 방식을 지정한다.
 */
export function useLocalStorage<T>(
  key: string,
  initialValue: T,
  codec: StorageCodec<T> = {},
): [T, Dispatch<SetStateAction<T>>] {
  const serialize = codec.serialize ?? JSON.stringify;
  const deserialize = codec.deserialize ?? ((raw: string) => JSON.parse(raw) as T);

  const [value, setValue] = useState<T>(() => {
    try {
      const raw = localStorage.getItem(key);
      return raw === null ? initialValue : deserialize(raw);
    } catch {
      return initialValue;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(key, serialize(value));
    } catch {
      // 용량 초과 등으로 저장에 실패해도 화면 동작은 유지한다.
    }
    // serialize는 렌더마다 새로 만들어질 수 있어 의존성에서 제외한다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, value]);

  return [value, setValue];
}
