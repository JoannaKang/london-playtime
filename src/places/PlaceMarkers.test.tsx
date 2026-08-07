import { render } from '@testing-library/react';
import { MapContext } from '../maps/MapContext';
import { CURRENT_PLACE_SCHEMA_VERSION, type Place } from '../shared/place';
import type { Category } from '../shared/taxonomy';
import { CATEGORY_GLYPHS } from './categoryGlyphs';
import { PlaceMarkers } from './PlaceMarkers';

class FakeMarker {
  static instances: FakeMarker[] = [];
  static MAX_ZINDEX = 1_000_000;

  readonly listeners = new Map<string, () => void>();
  readonly setMap = vi.fn();
  readonly setIcon = vi.fn();
  readonly setZIndex = vi.fn();
  readonly setPosition = vi.fn();
  readonly setTitle = vi.fn();

  constructor(readonly options: google.maps.MarkerOptions) {
    FakeMarker.instances.push(this);
  }

  addListener(event: string, handler: () => void) {
    this.listeners.set(event, handler);
    return { remove: () => {} };
  }
}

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
const svgOf = (icon: unknown): string =>
  decodeURIComponent(String((icon as google.maps.Icon).url).replace(/^data:[^,]+,/, ''));

const fakeMap = {} as google.maps.Map;

const sizeOf = (icon: google.maps.Icon) => icon.scaledSize as unknown as FakeSize;

const categories: Category[] = [
  { slug: 'cafe', label: '카페', iconKey: 'cup', colorToken: 'category-cafe', order: 1, isActive: true },
  {
    slug: 'museum',
    label: '뮤지엄',
    iconKey: 'building-columns',
    colorToken: 'category-museum',
    order: 2,
    isActive: true,
  },
];

const place = (id: string, categorySlug = 'cafe'): Place => ({
  id,
  schemaVersion: CURRENT_PLACE_SCHEMA_VERSION,
  name: id,
  address: 'London',
  location: { lat: 51.5, lng: -0.1 },
  categorySlug,
  summary: '',
  attributes: {},
  tags: [],
  photos: [],
  status: 'approved',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
});

const markers = (places: Place[], selectedPlaceId?: string | null, onSelect?: (place: Place) => void) => (
  <MapContext.Provider value={fakeMap}>
    <PlaceMarkers
      places={places}
      categories={categories}
      selectedPlaceId={selectedPlaceId}
      onSelect={onSelect}
    />
  </MapContext.Provider>
);

beforeEach(() => {
  FakeMarker.instances = [];
  vi.stubGlobal('google', { maps: { Marker: FakeMarker, Point: FakePoint, Size: FakeSize } });
  document.documentElement.style.setProperty('--category-cafe', '#86541F');
  document.documentElement.style.setProperty('--category-default', '#566270');
});

afterEach(() => {
  vi.unstubAllGlobals();
  document.documentElement.removeAttribute('style');
});

describe('PlaceMarkers', () => {
  it('장소마다 핀을 하나씩 만든다', () => {
    render(markers([place('a'), place('b')]));

    expect(FakeMarker.instances).toHaveLength(2);
  });

  it('핀을 장소 좌표에 놓고 이름을 붙인다', () => {
    render(markers([place('Dishoom')]));

    expect(FakeMarker.instances[0].options).toMatchObject({
      position: { lat: 51.5, lng: -0.1 },
      title: 'Dishoom',
    });
  });

  it('카테고리마다 다른 아이콘을 핀 안에 그린다', () => {
    render(markers([place('a', 'cafe'), place('b', 'museum')]));

    const [cafe, museum] = FakeMarker.instances.map((marker) => svgOf(marker.options.icon));
    expect(cafe).toContain(CATEGORY_GLYPHS.cup);
    expect(museum).toContain(CATEGORY_GLYPHS['building-columns']);
  });

  it('핀을 누르면 그 장소를 알려준다', () => {
    const onSelect = vi.fn();
    const target = place('Dishoom');
    render(markers([target], null, onSelect));

    FakeMarker.instances[0].listeners.get('click')?.();

    expect(onSelect).toHaveBeenCalledWith(target);
  });

  it('선택된 핀을 더 크게 그린다', () => {
    render(markers([place('a'), place('b')], 'a'));

    const [selected, other] = FakeMarker.instances.map(
      (marker) => marker.setIcon.mock.calls.at(-1)?.[0] as google.maps.Icon,
    );
    expect(sizeOf(selected).height).toBeGreaterThan(sizeOf(other).height);
  });

  it('선택된 핀을 다른 핀 위에 올린다', () => {
    render(markers([place('a'), place('b')], 'a'));

    // 커진 핀이 옆 핀 뒤로 들어가면 오히려 더 헷갈립니다.
    expect(FakeMarker.instances[0].setZIndex).toHaveBeenLastCalledWith(FakeMarker.MAX_ZINDEX + 1);
    expect(FakeMarker.instances[1].setZIndex).toHaveBeenLastCalledWith(null);
  });

  it('선택이 바뀌어도 핀을 다시 만들지 않는다', () => {
    const places = [place('a'), place('b')];
    const { rerender } = render(markers(places, null));

    rerender(markers(places, 'a'));

    // 다시 만들면 지도가 눈에 띄게 깜빡입니다.
    expect(FakeMarker.instances).toHaveLength(2);
  });

  it('사라진 장소의 핀은 지도에서 뗀다', () => {
    const { unmount } = render(markers([place('a')]));

    unmount();

    expect(FakeMarker.instances[0].setMap).toHaveBeenCalledWith(null);
  });

  it('장소 목록이 그대로면 핀을 다시 만들지 않는다', () => {
    const places = [place('a')];
    const { rerender } = render(markers(places, null, () => {}));

    rerender(markers(places, null, () => {}));

    expect(FakeMarker.instances).toHaveLength(1);
  });

  it('필터로 목록이 바뀌어도 남는 핀은 다시 만들지 않는다', () => {
    const cafe = place('cafe-1');
    const museum = place('museum-1', 'museum');
    const { rerender } = render(markers([cafe, museum]));

    // 카테고리 칩을 누른 상황입니다. 배열은 새것이지만 카페는 그대로 남습니다.
    rerender(markers([cafe]));

    /*
     * 예전에는 목록이 바뀔 때마다 전부 지웠다 다시 만들었습니다. 걸러진
     * 목록은 늘 새 배열이라, 그대로 남아야 할 핀까지 사라졌다 나타났습니다.
     * 필터를 누를 때마다 지도가 깜빡이던 것이 이것입니다.
     */
    expect(FakeMarker.instances).toHaveLength(2);
    expect(FakeMarker.instances[0].setMap).not.toHaveBeenCalled();
  });

  it('빠진 장소의 핀만 뗀다', () => {
    const cafe = place('cafe-1');
    const museum = place('museum-1', 'museum');
    const { rerender } = render(markers([cafe, museum]));

    rerender(markers([cafe]));

    // 뮤지엄만 떨어지고 카페는 지도에 그대로 있어야 합니다.
    expect(FakeMarker.instances[1].setMap).toHaveBeenCalledWith(null);
    expect(FakeMarker.instances[0].setMap).not.toHaveBeenCalled();
  });

  it('새로 들어온 장소의 핀만 만든다', () => {
    const cafe = place('cafe-1');
    const { rerender } = render(markers([cafe]));

    rerender(markers([cafe, place('museum-1', 'museum')]));

    // 필터를 풀어 하나가 돌아온 상황입니다. 있던 핀은 건드리지 않습니다.
    expect(FakeMarker.instances).toHaveLength(2);
  });

  it('장소 정보가 바뀌면 남은 핀도 맞춘다', () => {
    const before = place('cafe-1');
    const { rerender } = render(markers([before]));

    const after = { ...before, name: '이름이 바뀐 카페', location: { lat: 51.6, lng: -0.2 } };
    rerender(markers([after]));

    /*
     * 정정이 반영되면 이름이나 좌표가 바뀝니다. 핀을 다시 만들지 않으니
     * 여기서 안 맞추면 옛 값이 그대로 남습니다.
     */
    expect(FakeMarker.instances).toHaveLength(1);
    expect(FakeMarker.instances[0].setTitle).toHaveBeenCalledWith('이름이 바뀐 카페');
    expect(FakeMarker.instances[0].setPosition).toHaveBeenCalledWith({ lat: 51.6, lng: -0.2 });
  });

  it('핀을 누르면 지금 값을 넘긴다', () => {
    const before = place('cafe-1');
    const onSelect = vi.fn();
    const { rerender } = render(markers([before], null, onSelect));

    const after = { ...before, name: '이름이 바뀐 카페' };
    rerender(markers([after], null, onSelect));
    FakeMarker.instances[0].listeners.get('click')?.();

    /*
     * 처리기가 만들 때의 place를 붙잡고 있으면, 핀이 오래 살아남는 지금
     * 구조에서는 정정된 뒤에도 옛 값을 넘깁니다.
     */
    expect(onSelect).toHaveBeenCalledWith(after);
  });

  it('지도 밖에서 쓰면 분명한 오류를 낸다', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});

    expect(() => render(<PlaceMarkers places={[]} categories={categories} />)).toThrow(
      'MapView 안에서만',
    );

    vi.restoreAllMocks();
  });
});
