import type { Category } from '../shared/taxonomy';
import { markerIcon } from './markerIcon';
import { PIN_PATH_FALLBACK, PIN_PATHS } from './pinShapes';

const category = (overrides: Partial<Category> = {}): Category => ({
  slug: 'cafe',
  label: '카페',
  iconKey: 'cup',
  colorToken: 'category-cafe',
  order: 1,
  isActive: true,
  ...overrides,
});

class FakePoint {
  constructor(
    readonly x: number,
    readonly y: number,
  ) {}
}

beforeEach(() => {
  vi.stubGlobal('google', { maps: { Point: FakePoint } });
  document.documentElement.style.setProperty('--category-cafe', '#86541F');
  document.documentElement.style.setProperty('--category-default', '#566270');
});

afterEach(() => {
  vi.unstubAllGlobals();
  document.documentElement.removeAttribute('style');
});

describe('markerIcon', () => {
  it('카테고리에 맞는 모양을 쓴다', () => {
    expect(markerIcon(category({ iconKey: 'cup' }), false).path).toBe(PIN_PATHS.cup);
    expect(markerIcon(category({ iconKey: 'sparkles' }), false).path).toBe(PIN_PATHS.sparkles);
  });

  it('화면이 모르는 모양이면 기본 물방울로 떨어진다', () => {
    // 정의가 DB에 있어서 화면보다 먼저 새 카테고리가 들어올 수 있습니다.
    // 이때 핀이 안 그려지면 그 장소가 지도에서 사라집니다.
    expect(markerIcon(category({ iconKey: 'playground' }), false).path).toBe(PIN_PATH_FALLBACK);
  });

  it('카테고리 자체를 모르면 기본 물방울로 떨어진다', () => {
    expect(markerIcon(undefined, false).path).toBe(PIN_PATH_FALLBACK);
  });

  it('색은 CSS 토큰에서 읽는다', () => {
    // hex를 코드에 복제하면 색을 바꿀 때 두 곳을 고쳐야 합니다.
    expect(markerIcon(category(), false).fillColor?.toLowerCase()).toBe('#86541f');
  });

  it('정의되지 않은 색 토큰이면 기본 카테고리 색을 쓴다', () => {
    expect(markerIcon(category({ colorToken: 'category-unknown' }), false).fillColor).toBe('#566270');
  });

  it('선택된 핀을 더 크게 그린다', () => {
    expect(markerIcon(category(), false).scale).toBe(1);
    expect(markerIcon(category(), true).scale).toBe(1.3);
  });

  it('선택된 핀은 테두리도 두꺼워진다', () => {
    // 주변에 다른 핀이 없으면 크기 차이는 비교할 대상이 없어 안 읽힙니다.
    expect(markerIcon(category(), true).strokeWeight).toBeGreaterThan(
      markerIcon(category(), false).strokeWeight ?? 0,
    );
  });

  it('배율이 바뀌어도 핀 끝이 좌표에서 움직이지 않는다', () => {
    // anchor가 0이 아니면 확대할 때 anchor도 함께 커져서 핀이
    // 도로 건너편으로 튄 것처럼 보입니다.
    for (const selected of [false, true]) {
      expect(markerIcon(category(), selected).anchor).toMatchObject({ x: 0, y: 0 });
    }
  });
});
