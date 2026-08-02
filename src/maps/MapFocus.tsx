import { useEffect } from 'react';
import type { Coordinates } from '../shared/place';
import { useMap } from './MapContext';

export interface MapFocusProps {
  /** 화면에 보이게 할 지점. null이면 지도를 건드리지 않습니다. */
  target: Coordinates | null;
}

/**
 * 상세 시트가 열리면 선택한 핀이 시트 뒤로 가립니다.
 * 핀을 크게 강조해도 안 보이면 의미가 없으므로 위쪽으로 끌어올립니다.
 *
 * 시트는 화면 아래 최대 70%를 덮으므로 핀을 화면 높이의 15% 지점에 둡니다.
 * 지도 중앙이 50%이니 35%만큼 올리면 됩니다.
 */
const LIFT_RATIO = 0.35;

export function MapFocus({ target }: MapFocusProps) {
  const map = useMap();
  const lat = target?.lat ?? null;
  const lng = target?.lng ?? null;

  useEffect(() => {
    if (lat === null || lng === null) return;

    map.panTo({ lat, lng });

    // 지도를 아래로 밀면 그만큼 핀이 위로 올라옵니다.
    const height = map.getDiv()?.offsetHeight ?? 0;
    if (height > 0) map.panBy(0, height * LIFT_RATIO);
    // 좌표를 객체째로 의존성에 넣으면 렌더마다 지도가 움직입니다.
  }, [map, lat, lng]);

  return null;
}
