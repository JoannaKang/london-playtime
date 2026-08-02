import { useCallback, useState } from 'react';
import type { Coordinates } from '../shared/place';

export type GeolocationStatus = 'idle' | 'locating' | 'ready' | 'failed';

export interface GeolocationState {
  status: GeolocationStatus;
  position: Coordinates | null;
  /** status가 'failed'일 때만 채워지는 안내 문구. */
  message: string | null;
  locate: () => void;
}

/** 위치를 못 찾아도 지도는 계속 쓸 수 있으므로 오래 붙잡지 않습니다. */
const TIMEOUT_MS = 8000;

const MESSAGES = {
  denied: '위치 권한이 꺼져 있어요. 브라우저 설정에서 켤 수 있어요.',
  notFound: '위치를 찾지 못했어요. 지도를 직접 움직여보세요.',
  unsupported: '이 브라우저에서는 현재 위치를 쓸 수 없어요.',
};

/**
 * 현재 위치를 찾습니다.
 *
 * 화면에 들어오자마자 묻지 않고, 사용자가 버튼을 누른 그 순간에만 요청합니다.
 * 맥락 없이 뜬 권한 창은 거부율이 높은데, 한번 거부되면 브라우저 설정까지
 * 들어가야 되돌릴 수 있습니다. 잘못된 타이밍 한 번으로 기능을 영영 잃습니다.
 */
export function useGeolocation(): GeolocationState {
  const [status, setStatus] = useState<GeolocationStatus>('idle');
  const [position, setPosition] = useState<Coordinates | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const locate = useCallback(() => {
    if (!navigator.geolocation) {
      setStatus('failed');
      setMessage(MESSAGES.unsupported);
      return;
    }

    setStatus('locating');
    setMessage(null);

    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setPosition({ lat: coords.latitude, lng: coords.longitude });
        setStatus('ready');
      },
      (error) => {
        setStatus('failed');
        setMessage(toMessage(error));
      },
      {
        timeout: TIMEOUT_MS,
        // 갓 확인한 위치가 있으면 다시 재지 않습니다. 실내에서 GPS를 새로
        // 잡느라 오래 기다리는 것보다 1분 전 위치가 낫습니다.
        maximumAge: 60_000,
      },
    );
  }, []);

  return { status, position, message, locate };
}

function toMessage(error: GeolocationPositionError): string {
  // 거부는 사용자가 직접 되돌려야 하는 문제라 안내가 달라야 합니다.
  return error.code === error.PERMISSION_DENIED ? MESSAGES.denied : MESSAGES.notFound;
}
