import { useCallback, useEffect, useRef, useState } from 'react';

export type AsyncStatus = 'loading' | 'ready' | 'error';

export interface AsyncResource<T> {
  status: AsyncStatus;
  /** 아직 못 받았으면 null. 다시 불러오는 동안에는 이전 값이 남아 있습니다. */
  data: T | null;
  error: unknown;
  retry: () => void;
}

/**
 * 비동기 로딩의 공통 부분을 한곳에 모읍니다.
 *
 * load를 의존성 배열에 넣지 않는 게 핵심입니다. 호출부가 렌더마다 새 함수를
 * 만들면 로딩 완료가 리렌더를 부르고 리렌더가 다시 로딩을 불러 무한 루프가
 * 됩니다. 지도 로더에서 실제로 겪은 문제라, 여기서 구조적으로 막습니다.
 */
export function useAsyncResource<T>(load: () => Promise<T>): AsyncResource<T> {
  const [status, setStatus] = useState<AsyncStatus>('loading');
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [attempt, setAttempt] = useState(0);

  const loadRef = useRef(load);
  useEffect(() => {
    loadRef.current = load;
  }, [load]);

  useEffect(() => {
    let cancelled = false;
    setStatus('loading');
    setError(null);

    loadRef.current().then(
      (result) => {
        if (cancelled) return;
        setData(result);
        setStatus('ready');
      },
      (cause: unknown) => {
        if (cancelled) return;
        setError(cause);
        setStatus('error');
      },
    );

    return () => {
      cancelled = true;
    };
  }, [attempt]);

  const retry = useCallback(() => setAttempt((count) => count + 1), []);

  return { status, data, error, retry };
}
