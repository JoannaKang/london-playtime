import type { Category } from '../shared/taxonomy';
import { CATEGORY_GLYPHS, GLYPH_FALLBACK } from './categoryGlyphs';
import { markerIcon } from './markerIcon';
import { PIN_TIP, PIN_VIEWBOX } from './pinShapes';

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

class FakeSize {
  constructor(
    readonly width: number,
    readonly height: number,
  ) {}
}

/** data URI 안에 들어 있는 SVG 원문을 꺼냅니다. */
const svgOf = (icon: google.maps.Icon): string =>
  decodeURIComponent(icon.url.replace('data:image/svg+xml;charset=UTF-8,', ''));

const sizeOf = (icon: google.maps.Icon) => icon.scaledSize as unknown as FakeSize;
const anchorOf = (icon: google.maps.Icon) => icon.anchor as unknown as FakePoint;

beforeEach(() => {
  vi.stubGlobal('google', { maps: { Point: FakePoint, Size: FakeSize } });
  document.documentElement.style.setProperty('--category-cafe', '#86541F');
  document.documentElement.style.setProperty('--category-default', '#566270');
});

afterEach(() => {
  vi.unstubAllGlobals();
  document.documentElement.removeAttribute('style');
});

describe('markerIcon', () => {
  it('핀 안에 카테고리 아이콘을 그린다', () => {
    expect(svgOf(markerIcon(category({ iconKey: 'cup' }), false))).toContain(CATEGORY_GLYPHS.cup);
  });

  it('카테고리가 달라도 핀 모양은 같다', () => {
    // 모양까지 바꾸면 "같은 서비스의 핀"이라는 인상이 사라집니다.
    const cafe = svgOf(markerIcon(category({ iconKey: 'cup' }), false));
    const museum = svgOf(markerIcon(category({ iconKey: 'building-columns' }), false));

    expect(cafe).toContain('M18 48.5');
    expect(museum).toContain('M18 48.5');
  });

  it('화면이 모르는 아이콘이면 점으로 떨어진다', () => {
    // 정의가 DB에 있어서 화면보다 먼저 새 카테고리가 들어올 수 있습니다.
    // 이때 핀이 안 그려지면 그 장소가 지도에서 사라집니다.
    expect(svgOf(markerIcon(category({ iconKey: 'playground' }), false))).toContain(GLYPH_FALLBACK);
  });

  it('카테고리 자체를 몰라도 핀은 그린다', () => {
    expect(svgOf(markerIcon(undefined, false))).toContain(GLYPH_FALLBACK);
  });

  it('색은 CSS 토큰에서 읽는다', () => {
    // hex를 코드에 복제하면 색을 바꿀 때 두 곳을 고쳐야 합니다.
    expect(svgOf(markerIcon(category(), false)).toLowerCase()).toContain('#86541f');
  });

  it('정의되지 않은 색 토큰이면 기본 카테고리 색을 쓴다', () => {
    const svg = svgOf(markerIcon(category({ colorToken: 'category-unknown' }), false));

    expect(svg).toContain('#566270');
  });

  it('선택된 핀을 더 크게 그린다', () => {
    const base = sizeOf(markerIcon(category(), false));
    const selected = sizeOf(markerIcon(category(), true));

    expect(selected.height).toBeGreaterThan(base.height);
    expect(selected.width).toBeGreaterThan(base.width);
  });

  it('배율이 바뀌어도 핀 끝이 좌표에서 움직이지 않는다', () => {
    // 끝점이 그림 안에서 차지하는 비율은 배율과 무관하게 같아야 합니다.
    for (const selected of [false, true]) {
      const icon = markerIcon(category(), selected);
      const { width, height } = sizeOf(icon);
      const anchor = anchorOf(icon);

      expect(anchor.x / width).toBeCloseTo(PIN_TIP.x / PIN_VIEWBOX.width, 10);
      expect(anchor.y / height).toBeCloseTo(PIN_TIP.y / PIN_VIEWBOX.height, 10);
    }
  });

  it('같은 카테고리면 그림을 다시 만들지 않는다', () => {
    // 장소가 수백 곳이어도 만들어지는 그림은 카테고리 수만큼입니다.
    expect(markerIcon(category(), false)).toBe(markerIcon(category(), false));
  });
});
