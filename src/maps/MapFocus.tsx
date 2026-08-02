import { useEffect } from 'react';
import type { Coordinates } from '../shared/place';
import { useMap } from './MapContext';

export interface MapFocusProps {
  /** 화면에 보이게 할 지점. null이면 지도를 건드리지 않습니다. */
  target: Coordinates | null;
  /** 화면 아래쪽을 덮고 있는 요소의 높이(px). 상세 시트가 여기 해당합니다. */
  bottomInset?: number;
}

/**
 * 상세 시트가 열리면 선택한 핀이 시트 뒤로 가립니다.
 * 핀을 크게 강조해도 안 보이면 의미가 없으므로 위쪽으로 끌어올립니다.
 *
 * 얼마나 올릴지는 시트 높이에서 나옵니다. 가려지지 않은 영역의 한가운데가
 * 화면 중앙보다 시트 높이의 절반만큼 위에 있기 때문입니다.
 * 고정 비율로 올리면 시트가 짧을 때 핀과 시트 사이가 휑하게 벌어집니다.
 */
export function MapFocus({ target, bottomInset = 0 }: MapFocusProps) {
  const map = useMap();
  const lat = target?.lat ?? null;
  const lng = target?.lng ?? null;

  useEffect(() => {
    if (lat === null || lng === null) return;

    // 시트 높이를 재기 전에 한 번, 잰 뒤에 또 한 번 움직이면 지도가 두 번
    // 튑니다. 다음 프레임에 몰아서 실행해 마지막 값으로만 움직입니다.
    const frame = requestAnimationFrame(() => {
      map.panTo({ lat, lng });
      // 지도를 아래로 미는 만큼 핀이 위로 올라옵니다.
      if (bottomInset > 0) map.panBy(0, bottomInset / 2);
    });

    return () => cancelAnimationFrame(frame);
    // 좌표를 객체째로 의존성에 넣으면 렌더마다 지도가 움직입니다.
  }, [map, lat, lng, bottomInset]);

  return null;
}
