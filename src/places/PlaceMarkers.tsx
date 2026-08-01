import { useEffect, useRef } from 'react';
import { useMap } from '../maps/MapContext';
import type { Place } from '../shared/place';

export interface PlaceMarkersProps {
  places: Place[];
  onSelect?: (place: Place) => void;
}

/**
 * 장소 목록을 지도 위 핀으로 그립니다. 화면에 직접 렌더하는 요소는 없고
 * 지도 객체에 핀을 붙였다 떼는 일만 합니다.
 *
 * 카테고리별 색과 아이콘 모양은 아직 넣지 않았습니다.
 * ui 에이전트가 색을 정한 뒤에 붙입니다. 색만으로 구분하면
 * 색각 이상 사용자에게는 정보가 전달되지 않으므로 모양도 함께 바뀌어야 합니다.
 */
export function PlaceMarkers({ places, onSelect }: PlaceMarkersProps) {
  const map = useMap();

  // 콜백을 의존성에 넣으면 부모가 인라인 함수를 넘길 때마다
  // 핀을 전부 지웠다 다시 그립니다. 지도가 눈에 띄게 깜빡입니다.
  const onSelectRef = useRef(onSelect);
  useEffect(() => {
    onSelectRef.current = onSelect;
  }, [onSelect]);

  useEffect(() => {
    const markers = places.map((place) => {
      const marker = new google.maps.Marker({
        map,
        position: place.location,
        title: place.name,
      });

      marker.addListener('click', () => onSelectRef.current?.(place));
      return marker;
    });

    // 핀은 리액트가 관리하지 않는 객체라, 직접 떼지 않으면 지도에 남습니다.
    return () => {
      for (const marker of markers) {
        marker.setMap(null);
      }
    };
  }, [map, places]);

  return null;
}
