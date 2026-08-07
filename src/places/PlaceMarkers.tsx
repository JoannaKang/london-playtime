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
  /*
   * id로 핀을 붙잡아 둡니다. 값에 Place를 함께 담는 이유는 아래 맞춤에서
   * "이 핀이 무엇으로 만들어졌는지"와 지금 값을 견주기 위해서입니다.
   */
  const shownRef = useRef<Map<string, { marker: google.maps.Marker; place: Place }>>(new Map());

  // 콜백을 의존성에 넣으면 부모가 인라인 함수를 넘길 때마다
  // 핀을 전부 지웠다 다시 그립니다. 지도가 눈에 띄게 깜빡입니다.
  const onSelectRef = useRef(onSelect);
  useEffect(() => {
    onSelectRef.current = onSelect;
  }, [onSelect]);

  /*
   * 지도가 바뀌거나 화면이 닫히면 전부 뗍니다.
   *
   * 핀은 리액트가 관리하지 않는 객체라 직접 떼지 않으면 지도에 남습니다.
   * 아래 맞춤 효과보다 **먼저** 적어야 합니다 -- 리액트는 정리 함수를 적은
   * 순서대로 돌리므로, 지도가 바뀌면 여기서 다 뗀 뒤에 아래가 새 지도에
   * 다시 붙입니다. 순서가 반대면 새로 붙인 핀을 곧바로 떼어버립니다.
   */
  useEffect(() => {
    const shown = shownRef.current;
    return () => {
      for (const { marker } of shown.values()) marker.setMap(null);
      shown.clear();
    };
  }, [map]);

  /*
   * 있는 것은 두고, 없어진 것만 떼고, 새로 온 것만 만듭니다.
   *
   * 예전에는 목록이 바뀔 때마다 전부 지웠다 다시 만들었습니다. 그런데
   * 카테고리 칩을 하나 누르면 걸러진 목록이 새 배열이 되므로, 그대로
   * 남아야 할 핀까지 통째로 사라졌다 나타났습니다. 필터를 누를 때마다
   * 지도가 깜빡이던 것이 이것입니다.
   */
  useEffect(() => {
    const shown = shownRef.current;
    const byCategory = indexBySlug(categories);
    const wanted = new Set(places.map((place) => place.id));

    for (const [id, { marker }] of shown) {
      if (wanted.has(id)) continue;
      marker.setMap(null);
      shown.delete(id);
    }

    for (const place of places) {
      const already = shown.get(place.id);

      if (already) {
        /*
         * 살아남은 핀도 내용은 맞춥니다. 정정이 반영되면 이름이나 좌표가
         * 바뀔 수 있는데, 다시 만들지 않으니 여기서 안 맞추면 옛 값이
         * 그대로 남습니다.
         *
         * Place는 서버에서 온 스냅숏이라 값이 그대로면 객체도 그대로입니다.
         * 그래서 같은 객체인지만 보면 됩니다 -- 필드를 하나씩 견줄 필요도,
         * 바뀌지 않았는데 지도를 건드릴 일도 없습니다.
         */
        if (already.place !== place) {
          already.marker.setPosition(place.location);
          already.marker.setTitle(place.name);
          shown.set(place.id, { marker: already.marker, place });
        }
        continue;
      }

      const marker = new google.maps.Marker({
        map,
        position: place.location,
        title: place.name,
        icon: markerIcon(byCategory.get(place.categorySlug), false),
      });

      /*
       * 누를 때 지금 값을 찾아 넘깁니다. 만들 때의 place를 붙잡고 있으면,
       * 핀이 오래 살아남는 지금 구조에서는 정정된 뒤에도 옛 값을 넘깁니다.
       */
      marker.addListener('click', () => {
        const current = shownRef.current.get(place.id)?.place;
        if (current) onSelectRef.current?.(current);
      });

      shown.set(place.id, { marker, place });
    }
  }, [map, places, categories]);

  // 선택이 바뀔 때 핀을 다시 만들지 않고 모양만 갈아끼웁니다.
  useEffect(() => {
    const byCategory = indexBySlug(categories);

    for (const place of places) {
      const marker = shownRef.current.get(place.id)?.marker;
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
