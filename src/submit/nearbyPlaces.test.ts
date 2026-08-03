import { CURRENT_PLACE_SCHEMA_VERSION, type Coordinates, type Place } from '../shared/place';
import { nearbyPlaces } from './nearbyPlaces';

const HERE: Coordinates = { lat: 51.5296, lng: -0.0553 };

/** 북쪽으로 대략 이만큼 떨어진 좌표를 만듭니다. 위도 0.0009도가 100m쯤입니다. */
const metresNorth = (metres: number): Coordinates => ({
  lat: HERE.lat + (metres / 1000) * 0.009,
  lng: HERE.lng,
});

const place = (id: string, location: Coordinates): Place => ({
  id,
  schemaVersion: CURRENT_PLACE_SCHEMA_VERSION,
  name: id,
  address: 'London',
  location,
  categorySlug: 'cafe',
  summary: '',
  attributes: {},
  tags: [],
  photos: [],
  status: 'approved',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
});

const names = (results: ReturnType<typeof nearbyPlaces>) => results.map((r) => r.place.name);

describe('nearbyPlaces', () => {
  it('아직 위치를 안 정했으면 아무것도 돌려주지 않는다', () => {
    expect(nearbyPlaces([place('a', HERE)], null)).toEqual([]);
  });

  it('반경 안의 장소를 찾는다', () => {
    const results = nearbyPlaces([place('같은 건물', metresNorth(20))], HERE);

    expect(names(results)).toEqual(['같은 건물']);
  });

  it('반경 밖은 빼놓는다', () => {
    // 300m면 다른 블록입니다. 이걸 "이미 있어요"라고 하면 진짜 새 장소가
    // 중복으로 몰려서 사람들이 이 안내를 아예 안 읽게 됩니다.
    expect(nearbyPlaces([place('먼 곳', metresNorth(300))], HERE)).toEqual([]);
  });

  it('가까운 순으로 돌려준다', () => {
    const results = nearbyPlaces(
      [place('멀리', metresNorth(120)), place('바로 옆', metresNorth(15))],
      HERE,
    );

    // 가장 가까운 것이 가장 헷갈리는 것입니다.
    expect(names(results)).toEqual(['바로 옆', '멀리']);
  });

  it('세 개까지만 돌려준다', () => {
    const crowd = [10, 20, 30, 40, 50].map((m) => place(`${m}m`, metresNorth(m)));

    // 넘게 보여주면 목록을 훑느라 정작 제출이 늦어집니다.
    expect(nearbyPlaces(crowd, HERE)).toHaveLength(3);
  });

  it('거리를 함께 돌려준다', () => {
    const [nearest] = nearbyPlaces([place('가까운 곳', metresNorth(100))], HERE);

    // 화면이 "50m 거리"처럼 보여주려면 이 값이 필요합니다.
    expect(nearest.distanceKm).toBeGreaterThan(0.09);
    expect(nearest.distanceKm).toBeLessThan(0.11);
  });

  it('반경을 바꿔 부를 수 있다', () => {
    const far = [place('먼 곳', metresNorth(300))];

    expect(nearbyPlaces(far, HERE, 0.5)).toHaveLength(1);
  });

  it('좌표가 깨진 장소는 건너뛴다', () => {
    const broken = { ...place('깨진 곳', HERE), location: { lat: Number.NaN, lng: 0 } };

    // 거리가 NaN이면 어떤 부등호에도 false라 저절로 빠지지만,
    // 우연에 기대면 나중에 비교 방향을 바꿀 때 조용히 새어 들어옵니다.
    expect(nearbyPlaces([broken], HERE)).toEqual([]);
  });

  it('목록이 비어 있어도 무너지지 않는다', () => {
    expect(nearbyPlaces([], HERE)).toEqual([]);
  });
});
