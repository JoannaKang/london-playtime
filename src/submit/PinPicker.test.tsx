import { render } from '@testing-library/react';
import { MapContext } from '../maps/MapContext';
import type { Coordinates } from '../shared/place';
import { PinPicker } from './PinPicker';

const YOUNG_VA: Coordinates = { lat: 51.5296, lng: -0.0553 };
const MOVED_TO: Coordinates = { lat: 51.53, lng: -0.056 };

const listeners: Record<string, () => void> = {};
const removed: string[] = [];
const panTo = vi.fn();
const setZoom = vi.fn();
let middle: Coordinates | null = YOUNG_VA;

const fakeMap = {
  panTo,
  setZoom,
  getCenter: () => {
    const here = middle;
    return here ? { lat: () => here.lat, lng: () => here.lng } : null;
  },
  addListener: (event: string, handler: () => void) => {
    listeners[event] = handler;
    return { remove: () => removed.push(event) };
  },
} as unknown as google.maps.Map;

const fire = (event: string) => listeners[event]?.();

beforeEach(() => {
  for (const key of Object.keys(listeners)) delete listeners[key];
  removed.length = 0;
  panTo.mockClear();
  setZoom.mockClear();
  middle = YOUNG_VA;
});

const setup = (center: Coordinates | null = null) => {
  const onChange = vi.fn();
  const view = render(
    <MapContext.Provider value={fakeMap}>
      <PinPicker center={center} onChange={onChange} />
    </MapContext.Provider>,
  );
  return { onChange, ...view };
};

describe('PinPicker', () => {
  it('핀을 화면 위에 얹기만 하고 지도를 가로채지 않는다', () => {
    setup();

    // 핀이 덮은 자리에서 지도가 안 밀리면, 하필 사람들이 손가락을 얹는
    // 한가운데가 안 움직입니다.
    const pin = document.querySelector('.pin-picker');
    expect(pin).toHaveAttribute('aria-hidden', 'true');
  });

  it('아직 정하지 않았으면 핀을 흐리게 그린다', () => {
    setup();

    // 진하게 그리면 이미 놓인 것으로 읽힙니다. 그 상태로 다음을 누르면
    // "위치를 먼저 정해주세요"가 떠서 화면과 말이 어긋납니다.
    expect(document.querySelector('.pin-picker')).toHaveClass('pin-picker--waiting');
  });

  it('정해진 뒤에는 핀을 진하게 그린다', () => {
    setup(YOUNG_VA);

    expect(document.querySelector('.pin-picker')).not.toHaveClass('pin-picker--waiting');
  });

  it('사용자가 건드리기 전에는 좌표를 올리지 않는다', () => {
    const { onChange } = setup();

    // 지도를 띄우면 idle이 한 번 저절로 납니다. 그때 올려버리면 아무도
    // 고르지 않은 런던 중심이 "고른 위치"가 되어 그대로 제출됩니다.
    fire('idle');

    expect(onChange).not.toHaveBeenCalled();
  });

  it('지도를 민 뒤 멈추면 한가운데 좌표를 올린다', () => {
    const { onChange } = setup();

    fire('dragstart');
    middle = MOVED_TO;
    fire('idle');

    expect(onChange).toHaveBeenCalledWith(MOVED_TO);
  });

  it('미는 도중에는 올리지 않는다', () => {
    const { onChange } = setup();

    fire('dragstart');

    // 매 프레임 올리면 상위가 초당 수십 번 다시 그려집니다.
    expect(onChange).not.toHaveBeenCalled();
  });

  it('줌을 바꿔도 위치를 다시 읽는다', () => {
    const { onChange } = setup();

    fire('zoom_changed');
    middle = MOVED_TO;
    fire('idle');

    // 줌만 바꿔도 한가운데가 가리키는 지점의 정밀도가 달라집니다.
    expect(onChange).toHaveBeenCalledWith(MOVED_TO);
  });

  it('넘겨받은 위치로 지도를 옮기고 확대한다', () => {
    // 지도는 다른 곳을 보고 있습니다. 바깥에서(현재 위치·이름 찾기) 옮긴 경우입니다.
    middle = { lat: 51.5074, lng: -0.1278 };

    setup(YOUNG_VA);

    expect(panTo).toHaveBeenCalledWith(YOUNG_VA);
    // 동네가 보이는 배율로 시작하므로, 정해진 뒤에는 확대해야 입구를 맞춥니다.
    expect(setZoom).toHaveBeenCalledWith(17);
  });

  it('우리가 올려보낸 좌표가 되돌아온 것은 무시한다', () => {
    // 지도가 이미 그 자리에 있습니다. 여기서 다시 움직이면 사용자가 맞춰둔
    // 배율이 드래그할 때마다 되돌아갑니다.
    setup(YOUNG_VA);

    expect(panTo).not.toHaveBeenCalled();
    expect(setZoom).not.toHaveBeenCalled();
  });

  it('프로그램이 옮긴 것은 사용자가 고른 것으로 세지 않는다', () => {
    middle = { lat: 51.5074, lng: -0.1278 };
    const { onChange } = setup(YOUNG_VA);
    middle = YOUNG_VA;

    // panTo가 만드는 idle로 좌표가 다시 올라가면, 부모가 방금 정한 값이
    // 제자리에서 덮어써집니다.
    fire('idle');

    expect(onChange).not.toHaveBeenCalled();
  });

  it('옮긴 뒤 사용자가 다시 밀면 그때는 올린다', () => {
    middle = { lat: 51.5074, lng: -0.1278 };
    const { onChange } = setup(YOUNG_VA);

    fire('dragstart');
    middle = MOVED_TO;
    fire('idle');

    expect(onChange).toHaveBeenCalledWith(MOVED_TO);
  });

  it('한가운데를 읽을 수 없으면 아무것도 올리지 않는다', () => {
    const { onChange } = setup();

    fire('dragstart');
    middle = null;
    fire('idle');

    expect(onChange).not.toHaveBeenCalled();
  });

  it('화면에서 사라질 때 리스너를 거둔다', () => {
    const { unmount } = setup();

    unmount();

    // 지도는 남고 이 컴포넌트만 사라지므로, 안 거두면 리스너가 쌓입니다.
    expect(removed).toEqual(expect.arrayContaining(['dragstart', 'zoom_changed', 'idle']));
  });
});
