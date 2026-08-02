import { useEffect, useRef } from 'react';
import { useMap } from '../maps/MapContext';
import type { Place } from '../shared/place';
import type { Category } from '../shared/taxonomy';
import { markerIcon } from './markerIcon';

export interface PlaceMarkersProps {
  places: Place[];
  categories: Category[];
  selectedPlaceId?: string | null;
  onSelect?: (place: Place) => void;
}

/**
 * 장소 목록을 지도 위 핀으로 그립니다. 화면에 직접 렌더하는 요소는 없고
 * 지도 객체에 핀을 붙였다 떼는 일만 합니다.
 */
export function PlaceMarkers({
  places,
  categories,
  selectedPlaceId = null,
  onSelect,
}: PlaceMarkersProps) {
  const map = useMap();
  const markersRef = useRef<Map<string, google.maps.Marker>>(new Map());

  // 콜백을 의존성에 넣으면 부모가 인라인 함수를 넘길 때마다
  // 핀을 전부 지웠다 다시 그립니다. 지도가 눈에 띄게 깜빡입니다.
  const onSelectRef = useRef(onSelect);
  useEffect(() => {
    onSelectRef.current = onSelect;
  }, [onSelect]);

  useEffect(() => {
    const markers = new Map<string, google.maps.Marker>();
    const byCategory = indexBySlug(categories);

    for (const place of places) {
      const marker = new google.maps.Marker({
        map,
        position: place.location,
        title: place.name,
        icon: markerIcon(byCategory.get(place.categorySlug), false),
      });

      marker.addListener('click', () => onSelectRef.current?.(place));
      markers.set(place.id, marker);
    }

    markersRef.current = markers;

    // 핀은 리액트가 관리하지 않는 객체라, 직접 떼지 않으면 지도에 남습니다.
    return () => {
      for (const marker of markers.values()) {
        marker.setMap(null);
      }
      markersRef.current = new Map();
    };
  }, [map, places, categories]);

  // 선택이 바뀔 때 핀을 다시 만들지 않고 모양만 갈아끼웁니다.
  useEffect(() => {
    const byCategory = indexBySlug(categories);

    for (const place of places) {
      const marker = markersRef.current.get(place.id);
      if (!marker) continue;

      const selected = place.id === selectedPlaceId;
      marker.setIcon(markerIcon(byCategory.get(place.categorySlug), selected));
      // 커진 핀이 옆 핀 뒤로 들어가면 오히려 더 헷갈립니다.
      marker.setZIndex(selected ? topZIndex() : null);
    }
  }, [places, categories, selectedPlaceId]);

  return null;
}

function indexBySlug(categories: Category[]): Map<string, Category> {
  return new Map(categories.map((category) => [category.slug, category]));
}

function topZIndex(): number {
  return (google.maps.Marker.MAX_ZINDEX ?? 1_000_000) + 1;
}
