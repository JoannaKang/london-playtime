import { renderHook, waitFor } from '@testing-library/react';
import { IMPORTED_PLACES } from '../data/places.generated';
import { CURRENT_PLACE_SCHEMA_VERSION, type Place, type PlaceStatus } from '../shared/place';
import { usePlaces } from './usePlaces';

const place = (id: string, status: PlaceStatus): Place => ({
  id,
  schemaVersion: CURRENT_PLACE_SCHEMA_VERSION,
  name: id,
  address: 'London',
  location: { lat: 51.5, lng: -0.1 },
  categorySlug: 'cafe',
  summary: '',
  attributes: {},
  tags: [],
  photos: [],
  status,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
});

/*
 * 고정된 목록이 필요할 때 씁니다. 예전에는 이게 usePlaces의 기본값이어서,
 * App이 DB를 부르지 않는데도 지도에 장소가 그려졌습니다. 이제 넣어주는
 * 쪽에서만 씁니다.
 */
const imported = () => Promise.resolve(IMPORTED_PLACES);

describe('usePlaces', () => {
  it('불러오기 전에는 빈 목록이다', () => {
    const { result } = renderHook(() => usePlaces(() => new Promise(() => {})));

    expect(result.current.status).toBe('loading');
    expect(result.current.places).toEqual([]);
  });

  it('가져온 장소를 그대로 준다', async () => {
    const { result } = renderHook(() => usePlaces(imported));

    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(result.current.places).toHaveLength(IMPORTED_PLACES.length);
  });

  it('승인되지 않은 장소는 지도에 내보내지 않는다', async () => {
    const fetch = () =>
      Promise.resolve([place('승인됨', 'approved'), place('대기중', 'pending'), place('거절됨', 'rejected')]);
    const { result } = renderHook(() => usePlaces(fetch));

    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(result.current.places.map((p) => p.id)).toEqual(['승인됨']);
  });

  it('실패하면 빈 목록을 유지해 지도가 깨지지 않는다', async () => {
    const { result } = renderHook(() => usePlaces(() => Promise.reject(new Error('연결 실패'))));

    await waitFor(() => expect(result.current.status).toBe('error'));
    expect(result.current.places).toEqual([]);
  });

  it('같은 데이터면 배열 참조를 유지한다', async () => {
    const { result, rerender } = renderHook(() => usePlaces(imported));
    await waitFor(() => expect(result.current.status).toBe('ready'));

    const before = result.current.places;
    rerender();

    expect(result.current.places).toBe(before);
  });
});
