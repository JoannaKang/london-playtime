import { useEffect, useRef } from 'react';
import type { Coordinates } from '../shared/place';
import type { GoogleMapsLoader } from './googleMapsLoader';
import { useGoogleMapsScript } from './useGoogleMapsScript';
import './MapView.css';

/** 센트럴 런던. Zone 1~2가 한 화면에 들어오는 줌입니다. */
export const LONDON_CENTER: Coordinates = { lat: 51.5074, lng: -0.1278 };
export const DEFAULT_ZOOM = 12;

export interface MapViewProps {
  loadScript: GoogleMapsLoader;
  center?: Coordinates;
  zoom?: number;
}

export function MapView({ loadScript, center = LONDON_CENTER, zoom = DEFAULT_ZOOM }: MapViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const { status, message, retry } = useGoogleMapsScript(loadScript);
  const { lat, lng } = center;

  useEffect(() => {
    const container = containerRef.current;
    if (status !== 'ready' || !container) return;

    new google.maps.Map(container, {
      center: { lat, lng },
      zoom,
      // 기본 컨트롤은 화면을 잡아먹으면서 한 손 조작에 도움이 되지 않습니다.
      // 필요한 조작은 우리가 엄지 닿는 위치에 따로 놓습니다.
      disableDefaultUI: true,
      // 구글이 얹어주는 장소 아이콘을 누르면 우리 정보 대신 구글 정보창이 뜹니다.
      clickableIcons: false,
    });
    // center를 객체째로 의존성에 넣으면 렌더마다 지도를 다시 만듭니다.
  }, [status, lat, lng, zoom]);

  if (status === 'error') {
    return (
      <div className="map-view map-view--message" role="alert">
        <p>{message}</p>
        <button type="button" onClick={retry}>
          다시 시도
        </button>
      </div>
    );
  }

  return (
    <div className="map-view">
      <div ref={containerRef} className="map-view__canvas" role="region" aria-label="장소 지도" />
      {status === 'loading' && (
        <p className="map-view__loading" aria-live="polite">
          지도를 불러오는 중
        </p>
      )}
    </div>
  );
}
