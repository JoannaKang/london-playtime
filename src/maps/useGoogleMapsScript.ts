import { useCallback, useEffect, useRef, useState } from 'react';
import { GoogleMapsLoadError, type GoogleMapsLoader } from './googleMapsLoader';

export type GoogleMapsScriptStatus = 'loading' | 'ready' | 'error';

export interface GoogleMapsScriptState {
  status: GoogleMapsScriptStatus;
  /** status가 'error'일 때만 채워지는 사용자용 안내 문구. */
  message: string | null;
  retry: () => void;
}

/**
 * 원인별 안내 문구.
 *
 * 구글이 준 에러 원문이나 환경변수 이름을 그대로 노출하지 않습니다.
 * 아이를 안고 밖에 서 있는 사용자에게 필요한 건 원인 분석이 아니라
 * "지금 뭘 하면 되는지"입니다.
 */
const MESSAGES: Record<string, string> = {
  'missing-key': '지도를 표시할 수 없어요. 설정에 문제가 있습니다.',
  'load-failed': '지도를 불러오지 못했어요. 네트워크를 확인해 주세요.',
};

const FALLBACK_MESSAGE = '지도를 불러오지 못했어요.';

/** 지도 SDK 로딩 상태를 화면이 쓸 수 있는 형태로 바꿉니다. */
export function useGoogleMapsScript(load: GoogleMapsLoader): GoogleMapsScriptState {
  const [status, setStatus] = useState<GoogleMapsScriptStatus>('loading');
  const [message, setMessage] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  // load를 의존성에 그대로 넣으면, 호출부가 렌더마다 새 함수를 만들 때
  // 로딩과 완료가 서로를 다시 부르는 무한 루프가 됩니다.
  // 최신 함수는 ref로 들고 있고, 다시 부르는 건 retry로만 하게 합니다.
  const loadRef = useRef(load);
  useEffect(() => {
    loadRef.current = load;
  }, [load]);

  useEffect(() => {
    let cancelled = false;
    setStatus('loading');
    setMessage(null);

    loadRef.current().then(
      () => {
        if (!cancelled) setStatus('ready');
      },
      (error: unknown) => {
        if (cancelled) return;
        setStatus('error');
        setMessage(toMessage(error));
      },
    );

    return () => {
      cancelled = true;
    };
  }, [attempt]);

  const retry = useCallback(() => setAttempt((count) => count + 1), []);

  return { status, message, retry };
}

function toMessage(error: unknown): string {
  if (error instanceof GoogleMapsLoadError) {
    return MESSAGES[error.reason] ?? FALLBACK_MESSAGE;
  }
  return FALLBACK_MESSAGE;
}
