import { render } from '@testing-library/react';
import { MapContext } from './MapContext';
import { MapFocus } from './MapFocus';

const panTo = vi.fn();
const panBy = vi.fn();
let viewportHeight = 800;

const fakeMap = {
  panTo,
  panBy,
  getDiv: () => ({ offsetHeight: viewportHeight }),
} as unknown as google.maps.Map;

const focus = (target: { lat: number; lng: number } | null) => (
  <MapContext.Provider value={fakeMap}>
    <MapFocus target={target} />
  </MapContext.Provider>
);

beforeEach(() => {
  panTo.mockClear();
  panBy.mockClear();
  viewportHeight = 800;
});

describe('MapFocus', () => {
  it('아무것도 고르지 않았으면 지도를 건드리지 않는다', () => {
    render(focus(null));

    // 사용자가 보던 위치를 마음대로 옮기면 안 됩니다.
    expect(panTo).not.toHaveBeenCalled();
    expect(panBy).not.toHaveBeenCalled();
  });

  it('고른 지점으로 지도를 옮긴다', () => {
    render(focus({ lat: 51.5074, lng: -0.1278 }));

    expect(panTo).toHaveBeenCalledWith({ lat: 51.5074, lng: -0.1278 });
  });

  it('시트에 가리지 않도록 핀을 위로 끌어올린다', () => {
    render(focus({ lat: 51.5, lng: -0.1 }));

    // 지도를 아래로 미는 만큼 핀이 위로 올라옵니다.
    expect(panBy).toHaveBeenCalledWith(0, 800 * 0.35);
  });

  it('화면 높이에 비례해서 끌어올린다', () => {
    viewportHeight = 400;

    render(focus({ lat: 51.5, lng: -0.1 }));

    expect(panBy).toHaveBeenCalledWith(0, 400 * 0.35);
  });

  it('화면 높이를 알 수 없으면 옮기기만 한다', () => {
    viewportHeight = 0;

    render(focus({ lat: 51.5, lng: -0.1 }));

    expect(panTo).toHaveBeenCalled();
    expect(panBy).not.toHaveBeenCalled();
  });

  it('같은 지점이면 다시 움직이지 않는다', () => {
    const { rerender } = render(focus({ lat: 51.5, lng: -0.1 }));

    rerender(focus({ lat: 51.5, lng: -0.1 }));

    // 렌더마다 지도가 움직이면 사용자가 지도를 조작할 수 없습니다.
    expect(panTo).toHaveBeenCalledTimes(1);
  });

  it('다른 장소를 고르면 그쪽으로 옮긴다', () => {
    const { rerender } = render(focus({ lat: 51.5, lng: -0.1 }));

    rerender(focus({ lat: 51.55, lng: -0.18 }));

    expect(panTo).toHaveBeenLastCalledWith({ lat: 51.55, lng: -0.18 });
  });
});
