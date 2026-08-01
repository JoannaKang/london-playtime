import { useCallback, useEffect, useState } from 'react';
import { useAsyncResource, type AsyncStatus } from '../data/useAsyncResource';
import { onGoogleMapsAuthFailure } from './googleMapsAuthFailure';
import { GoogleMapsLoadError, type GoogleMapsLoader } from './googleMapsLoader';

export type GoogleMapsScriptStatus = AsyncStatus;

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

/**
 * 인증 실패는 사용자가 손쓸 수 없는 문제라 원인을 자세히 적지 않습니다.
 * 다만 "네트워크 확인"처럼 엉뚱한 행동을 유도하지도 않습니다.
 */
const AUTH_FAILED_MESSAGE = '지도를 표시할 수 없어요. 지도 키 설정을 확인해 주세요.';

/** 지도 SDK 로딩 상태를 화면이 쓸 수 있는 형태로 바꿉니다. */
export function useGoogleMapsScript(load: GoogleMapsLoader): GoogleMapsScriptState {
  const { status, error, retry: reload } = useAsyncResource(load);
  const [authFailed, setAuthFailed] = useState(false);

  useEffect(() => onGoogleMapsAuthFailure(() => setAuthFailed(true)), []);

  const retry = useCallback(() => {
    setAuthFailed(false);
    reload();
  }, [reload]);

  // 스크립트는 정상적으로 받아졌는데 키가 거부된 경우입니다.
  // 이걸 놓치면 우리 안내 대신 구글이 그린 회색 오류 화면이 그대로 보입니다.
  if (authFailed) {
    return { status: 'error', message: AUTH_FAILED_MESSAGE, retry };
  }

  return {
    status,
    message: status === 'error' ? toMessage(error) : null,
    retry,
  };
}

function toMessage(error: unknown): string {
  if (error instanceof GoogleMapsLoadError) {
    return MESSAGES[error.reason] ?? FALLBACK_MESSAGE;
  }
  return FALLBACK_MESSAGE;
}
