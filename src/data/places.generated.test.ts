import { CURRENT_PLACE_SCHEMA_VERSION } from '../shared/place';
import { INITIAL_ATTRIBUTES, INITIAL_CATEGORIES } from '../shared/taxonomy';
import { validateAttributes } from '../shared/validateAttributes';
import { IMPORTED_PLACES } from './places.generated';

/** 대런던 대략 범위. 좌표 부호를 실수하면 여기서 걸립니다. */
const LONDON_BOUNDS = { minLat: 51.28, maxLat: 51.7, minLng: -0.52, maxLng: 0.34 };

describe('가져온 장소 데이터', () => {
  it('id가 중복되지 않는다', () => {
    const ids = IMPORTED_PLACES.map((place) => place.id);

    expect(new Set(ids).size).toBe(ids.length);
  });

  it('존재하는 카테고리만 가리킨다', () => {
    const knownSlugs = new Set(INITIAL_CATEGORIES.map((category) => category.slug));

    for (const place of IMPORTED_PLACES) {
      expect(knownSlugs.has(place.categorySlug), `${place.id}의 카테고리가 없습니다`).toBe(true);
    }
  });

  it('좌표가 런던 안에 있다', () => {
    for (const place of IMPORTED_PLACES) {
      const { lat, lng } = place.location;
      expect(lat, `${place.id}의 위도`).toBeGreaterThan(LONDON_BOUNDS.minLat);
      expect(lat, `${place.id}의 위도`).toBeLessThan(LONDON_BOUNDS.maxLat);
      expect(lng, `${place.id}의 경도`).toBeGreaterThan(LONDON_BOUNDS.minLng);
      expect(lng, `${place.id}의 경도`).toBeLessThan(LONDON_BOUNDS.maxLng);
    }
  });

  it('속성이 서버 검증을 그대로 통과한다', () => {
    // 화면용 임시 데이터라도 실제 저장 규칙을 지켜야, 나중에 DB로 옮길 때
    // 화면이 한 번도 본 적 없는 모양의 데이터를 만나지 않습니다.
    for (const place of IMPORTED_PLACES) {
      const result = validateAttributes(place.attributes, INITIAL_ATTRIBUTES, place.categorySlug);

      expect(result.errors, `${place.id}: ${result.errors.join(', ')}`).toEqual([]);
      expect(Object.keys(result.values)).toHaveLength(Object.keys(place.attributes).length);
    }
  });

  it('지도에 뜨는 데이터이므로 모두 승인 상태다', () => {
    for (const place of IMPORTED_PLACES) {
      expect(place.status).toBe('approved');
    }
  });

  it('현재 스키마 버전을 갖는다', () => {
    for (const place of IMPORTED_PLACES) {
      expect(place.schemaVersion).toBe(CURRENT_PLACE_SCHEMA_VERSION);
    }
  });

  it('카테고리마다 최소 한 곳씩 있어 필터를 눈으로 확인할 수 있다', () => {
    const used = new Set(IMPORTED_PLACES.map((place) => place.categorySlug));

    for (const category of INITIAL_CATEGORIES) {
      expect(used.has(category.slug), `${category.slug} 카테고리에 예시 장소가 없습니다`).toBe(true);
    }
  });
});
