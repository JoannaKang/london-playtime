import { useMemo } from 'react';
import { useAsyncResource, type AsyncStatus } from '../data/useAsyncResource';
import type { Place } from '../shared/place';

export type PlacesFetcher = () => Promise<Place[]>;

export interface PlacesState {
  status: AsyncStatus;
  /** 승인된 장소만 담깁니다. */
  places: Place[];
  retry: () => void;
}

const NO_PLACES: Place[] = [];

/*
 * 가져오는 함수를 반드시 받습니다. 기본값을 두지 않습니다 — 예전에는
 * csv에서 만든 파일이 기본값이었고, 그래서 App이 DB를 부르지 않는데도
 * 지도에 장소가 그려졌습니다. 안 이어진 것이 이어진 것처럼 보였습니다.
 */
export function usePlaces(fetchPlaces: PlacesFetcher): PlacesState {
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
