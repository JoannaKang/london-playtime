import { render } from '@testing-library/react';
import { MapContext } from '../maps/MapContext';
import { CURRENT_PLACE_SCHEMA_VERSION, type Place } from '../shared/place';
import { PlaceMarkers } from './PlaceMarkers';

class FakeMarker {
  static instances: FakeMarker[] = [];
  readonly listeners = new Map<string, () => void>();
  readonly setMap = vi.fn();

  constructor(readonly options: google.maps.MarkerOptions) {
    FakeMarker.instances.push(this);
  }

  addListener(event: string, handler: () => void) {
    this.listeners.set(event, handler);
    return { remove: () => {} };
  }
}

const fakeMap = {} as google.maps.Map;

const place = (id: string, lat: number, lng: number): Place => ({
  id,
  schemaVersion: CURRENT_PLACE_SCHEMA_VERSION,
  name: id,
  address: 'London',
  location: { lat, lng },
  categorySlug: 'cafe',
  summary: '',
  attributes: {},
  tags: [],
  photos: [],
  status: 'approved',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
});

const renderMarkers = (places: Place[], onSelect?: (place: Place) => void) =>
  render(
    <MapContext.Provider value={fakeMap}>
      <PlaceMarkers places={places} onSelect={onSelect} />
    </MapContext.Provider>,
  );

beforeEach(() => {
  FakeMarker.instances = [];
  vi.stubGlobal('google', { maps: { Marker: FakeMarker } });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('PlaceMarkers', () => {
  it('장소마다 핀을 하나씩 만든다', () => {
    renderMarkers([place('a', 51.5, -0.1), place('b', 51.51, -0.12)]);

    expect(FakeMarker.instances).toHaveLength(2);
  });

  it('핀을 장소 좌표에 놓고 이름을 붙인다', () => {
    renderMarkers([place('Dishoom', 51.5113, -0.1273)]);

    expect(FakeMarker.instances[0].options).toMatchObject({
      position: { lat: 51.5113, lng: -0.1273 },
      title: 'Dishoom',
    });
  });

  it('핀을 누르면 그 장소를 알려준다', () => {
    const onSelect = vi.fn();
    const target = place('Dishoom', 51.5113, -0.1273);
    renderMarkers([target], onSelect);

    FakeMarker.instances[0].listeners.get('click')?.();

    expect(onSelect).toHaveBeenCalledWith(target);
  });

  it('사라진 장소의 핀은 지도에서 뗀다', () => {
    const { unmount } = renderMarkers([place('a', 51.5, -0.1)]);

    unmount();

    // 핀은 리액트가 관리하지 않아서 직접 떼지 않으면 지도에 남습니다.
    expect(FakeMarker.instances[0].setMap).toHaveBeenCalledWith(null);
  });

  it('장소 목록이 그대로면 핀을 다시 만들지 않는다', () => {
    const places = [place('a', 51.5, -0.1)];
    const { rerender } = renderMarkers(places);

    rerender(
      <MapContext.Provider value={fakeMap}>
        <PlaceMarkers places={places} onSelect={() => {}} />
      </MapContext.Provider>,
    );

    // 부모가 인라인 콜백을 넘겨도 핀을 다시 그리면 지도가 눈에 띄게 깜빡입니다.
    expect(FakeMarker.instances).toHaveLength(1);
  });

  it('지도 밖에서 쓰면 분명한 오류를 낸다', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});

    expect(() => render(<PlaceMarkers places={[]} />)).toThrow('MapView 안에서만');

    vi.restoreAllMocks();
  });
});
