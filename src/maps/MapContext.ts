import { createContext, useContext } from 'react';

/**
 * 만들어진 지도 인스턴스를 하위 컴포넌트에 전달합니다.
 *
 * 핀이나 오버레이는 지도가 준비된 뒤에만 의미가 있어서,
 * MapView가 준비되기 전에는 자식을 아예 그리지 않습니다.
 * 덕분에 자식 쪽에서 "지도가 아직 없으면" 분기를 매번 쓰지 않아도 됩니다.
 */
export const MapContext = createContext<google.maps.Map | null>(null);

export function useMap(): google.maps.Map {
  const map = useContext(MapContext);

  if (!map) {
    throw new Error('useMap은 MapView 안에서만 쓸 수 있습니다.');
  }

  return map;
}
