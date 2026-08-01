import { useMemo } from 'react';
import { MOCK_PLACES } from '../data/mockPlaces';
import { useAsyncResource, type AsyncStatus } from '../data/useAsyncResource';
import type { Place } from '../shared/place';

export type PlacesFetcher = () => Promise<Place[]>;

/**
 * DB를 붙이기 전까지 쓰는 임시 공급원입니다.
 * 나중에 GET /api/places를 부르는 함수로 바꾸면 화면 코드는 그대로입니다.
 */
export const fetchMockPlaces: PlacesFetcher = () => Promise.resolve(MOCK_PLACES);

export interface PlacesState {
  status: AsyncStatus;
  /** 승인된 장소만 담깁니다. */
  places: Place[];
  retry: () => void;
}

const NO_PLACES: Place[] = [];

export function usePlaces(fetchPlaces: PlacesFetcher = fetchMockPlaces): PlacesState {
  const { status, data, retry } = useAsyncResource(fetchPlaces);

  const places = useMemo(() => {
    if (!data) return NO_PLACES;
    // 서버가 승인된 것만 준다는 약속이지만 여기서 한 번 더 거릅니다.
    // 익명 제출을 받는 서비스에서 미승인 장소가 지도에 뜨는 건
    // 화면이 조금 비는 것과는 비교가 안 되는 사고입니다.
    return data.filter((place) => place.status === 'approved');
  }, [data]);

  return { status, places, retry };
}
