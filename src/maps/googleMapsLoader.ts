/**
 * Google Maps SDK를 필요한 시점에 한 번만 불러옵니다.
 *
 * 로더를 팩토리로 만든 이유는 테스트 때문입니다. 모듈 전역에 캐시를 두면
 * 테스트끼리 상태가 새기 때문에, 앱은 인스턴스 하나를 공유하고
 * 테스트는 매번 새 인스턴스를 만들어 쓰도록 했습니다.
 */

const SCRIPT_ID = 'google-maps-sdk';

export class GoogleMapsLoadError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'GoogleMapsLoadError';
  }
}

export type GoogleMapsLoader = () => Promise<void>;

export function createGoogleMapsLoader(apiKey: string | undefined): GoogleMapsLoader {
  let pending: Promise<void> | null = null;

  return function load(): Promise<void> {
    if (!apiKey) {
      return Promise.reject(
        new GoogleMapsLoadError('지도 API 키가 없습니다. 환경변수 VITE_GOOGLE_MAPS_API_KEY를 확인해주세요.'),
      );
    }

    if (pending) return pending;

    pending = new Promise<void>((resolve, reject) => {
      const script = document.createElement('script');
      script.id = SCRIPT_ID;
      script.async = true;
      script.src = buildScriptSrc(apiKey);

      script.addEventListener('load', () => resolve());
      script.addEventListener('error', () => {
        // 실패한 스크립트를 남겨두면 다시 시도할 수 없습니다.
        // 지하철처럼 신호가 끊기는 곳에서 재시도가 막히면 안 됩니다.
        script.remove();
        pending = null;
        reject(new GoogleMapsLoadError('지도를 불러오지 못했습니다. 네트워크 상태를 확인해주세요.'));
      });

      document.head.appendChild(script);
    });

    return pending;
  };
}

function buildScriptSrc(apiKey: string): string {
  const params = new URLSearchParams({
    key: apiKey,
    libraries: 'marker',
    // 지도 위 도로명·지명은 영문으로 둡니다. 런던 거리 표지판과 일치해야
    // 사용자가 실제로 길을 찾을 수 있습니다. 우리가 쓴 문구만 한국어입니다.
    language: 'en',
    region: 'GB',
    v: 'weekly',
  });

  return `https://maps.googleapis.com/maps/api/js?${params.toString()}`;
}
