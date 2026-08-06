import { render } from '@testing-library/react';
import { MapContext } from './MapContext';
import { MapTapAway } from './MapTapAway';

/** 지도에 붙은 click 처리기를 붙잡아 뒀다가 눌러봅니다. */
let taps: Array<() => void> = [];
const remove = vi.fn();

const addListener = vi.fn((event: string, handler: () => void) => {
  if (event === 'click') taps.push(handler);
  return { remove };
});

const fakeMap = { addListener } as unknown as google.maps.Map;

const mount = (onTap: (() => void) | null) =>
  render(
    <MapContext.Provider value={fakeMap}>
      <MapTapAway onTap={onTap} />
    </MapContext.Provider>,
  );

beforeEach(() => {
  taps = [];
  addListener.mockClear();
  remove.mockClear();
});

describe('MapTapAway', () => {
  it('지도를 누르면 알려준다', () => {
    const onTap = vi.fn();
    mount(onTap);

    taps[0]();

    /*
     * 시트는 모달이 아니라 뒤가 계속 보입니다. 사람은 그 뒤를 눌러
     * 치우려고 하고, 그게 지도 앱에서 카드를 닫는 가장 흔한 손짓입니다.
     */
    expect(onTap).toHaveBeenCalled();
  });

  it('할 일이 없으면 아무 일도 하지 않는다', () => {
    mount(null);

    // 시트가 없을 때 지도를 누르는 것은 그냥 지도를 누르는 것입니다.
    expect(() => taps[0]()).not.toThrow();
  });

  it('처리기가 바뀌어도 리스너를 다시 붙이지 않는다', () => {
    const first = vi.fn();
    const second = vi.fn();
    const { rerender } = mount(first);

    rerender(
      <MapContext.Provider value={fakeMap}>
        <MapTapAway onTap={second} />
      </MapContext.Provider>,
    );
    taps[0]();

    // 떼었다 붙이는 사이에 들어온 탭은 사라집니다.
    expect(addListener).toHaveBeenCalledTimes(1);
    expect(second).toHaveBeenCalled();
    expect(first).not.toHaveBeenCalled();
  });

  it('화면을 닫을 때 리스너를 걷는다', () => {
    const { unmount } = mount(vi.fn());

    unmount();

    // 안 걷으면 지도가 살아 있는 한 죽은 처리기가 계속 쌓입니다.
    expect(remove).toHaveBeenCalled();
  });
});
