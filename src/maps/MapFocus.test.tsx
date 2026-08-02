import { render, waitFor } from '@testing-library/react';
import { MapContext } from './MapContext';
import { MapFocus } from './MapFocus';

const panTo = vi.fn();
const panBy = vi.fn();

const fakeMap = { panTo, panBy } as unknown as google.maps.Map;

const focus = (target: { lat: number; lng: number } | null, bottomInset?: number) => (
  <MapContext.Provider value={fakeMap}>
    <MapFocus target={target} bottomInset={bottomInset} />
  </MapContext.Provider>
);

beforeEach(() => {
  panTo.mockClear();
  panBy.mockClear();
});

describe('MapFocus', () => {
  it('아무것도 고르지 않았으면 지도를 건드리지 않는다', async () => {
    render(focus(null, 400));

    // 사용자가 보던 위치를 마음대로 옮기면 안 됩니다.
    await new Promise((resolve) => requestAnimationFrame(resolve));
    expect(panTo).not.toHaveBeenCalled();
  });

  it('고른 지점으로 지도를 옮긴다', async () => {
    render(focus({ lat: 51.5074, lng: -0.1278 }));

    await waitFor(() => expect(panTo).toHaveBeenCalledWith({ lat: 51.5074, lng: -0.1278 }));
  });

  it('시트 높이의 절반만큼 핀을 끌어올린다', async () => {
    render(focus({ lat: 51.5, lng: -0.1 }, 400));

    // 가려지지 않은 영역의 한가운데는 화면 중앙보다 시트 높이의 절반 위입니다.
    await waitFor(() => expect(panBy).toHaveBeenCalledWith(0, 200));
  });

  it('시트가 짧으면 조금만 끌어올린다', async () => {
    render(focus({ lat: 51.5, lng: -0.1 }, 200));

    // 고정 비율로 올리면 시트가 짧을 때 핀과 시트 사이가 휑하게 벌어집니다.
    await waitFor(() => expect(panBy).toHaveBeenCalledWith(0, 100));
  });

  it('가리는 것이 없으면 옮기기만 한다', async () => {
    render(focus({ lat: 51.5, lng: -0.1 }, 0));

    await waitFor(() => expect(panTo).toHaveBeenCalled());
    expect(panBy).not.toHaveBeenCalled();
  });

  it('같은 지점이면 다시 움직이지 않는다', async () => {
    const { rerender } = render(focus({ lat: 51.5, lng: -0.1 }, 400));
    await waitFor(() => expect(panTo).toHaveBeenCalled());

    rerender(focus({ lat: 51.5, lng: -0.1 }, 400));

    // 렌더마다 지도가 움직이면 사용자가 지도를 조작할 수 없습니다.
    await new Promise((resolve) => requestAnimationFrame(resolve));
    expect(panTo).toHaveBeenCalledTimes(1);
  });

  it('시트 높이를 재기 전후로 지도가 두 번 튀지 않는다', async () => {
    // 시트를 그린 뒤에야 높이를 알 수 있어서 값이 두 번 들어옵니다.
    const { rerender } = render(focus({ lat: 51.5, lng: -0.1 }, 0));
    rerender(focus({ lat: 51.5, lng: -0.1 }, 400));

    await waitFor(() => expect(panBy).toHaveBeenCalledWith(0, 200));
    expect(panTo).toHaveBeenCalledTimes(1);
  });

  it('다른 장소를 고르면 그쪽으로 옮긴다', async () => {
    const { rerender } = render(focus({ lat: 51.5, lng: -0.1 }, 400));
    await waitFor(() => expect(panTo).toHaveBeenCalled());

    rerender(focus({ lat: 51.55, lng: -0.18 }, 400));

    await waitFor(() => expect(panTo).toHaveBeenLastCalledWith({ lat: 51.55, lng: -0.18 }));
  });
});
