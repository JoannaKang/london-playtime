import { act, renderHook } from '@testing-library/react';
import { usePlaceRoute } from './usePlaceRoute';

/** 기록을 실제로 만들지 않고, 무엇을 불렀는지만 봅니다. */
const spies = () => ({
  push: vi.spyOn(window.history, 'pushState'),
  replace: vi.spyOn(window.history, 'replaceState'),
  back: vi.spyOn(window.history, 'back').mockImplementation(() => {}),
});

/** 주소를 그 자리에 놓습니다. 표시가 붙은 기록인지도 함께 정합니다. */
const start = (path: string, state: unknown = null) => window.history.replaceState(state, '', path);

beforeEach(() => {
  vi.restoreAllMocks();
  start('/');
});

describe('처음 들어올 때', () => {
  it('장소 주소로 들어오면 그 시트가 열린 채로 시작한다', () => {
    start('/place/scenery');

    const { result } = renderHook(() => usePlaceRoute());

    expect(result.current.placeCode).toBe('scenery');
  });

  it('지도 주소로 들어오면 아무것도 안 열려 있다', () => {
    const { result } = renderHook(() => usePlaceRoute());

    expect(result.current.placeCode).toBeNull();
  });
});

describe('시트를 열 때', () => {
  it('닫혀 있었으면 기록을 쌓는다', () => {
    // 그래야 뒤로가기가 시트를 닫습니다.
    const spy = spies();
    const { result } = renderHook(() => usePlaceRoute());

    act(() => result.current.open('scenery'));

    expect(spy.push).toHaveBeenCalledWith({ placeSheet: true }, '', '/place/scenery');
    expect(result.current.placeCode).toBe('scenery');
  });

  it('열린 채로 다른 곳을 고르면 갈아끼운다', () => {
    /*
     * 핀을 옮길 때마다 쌓으면, 여러 곳을 구경한 사람이 나가려고 뒤로가기를
     * 그 횟수만큼 눌러야 합니다.
     */
    start('/place/scenery', { placeSheet: true });
    const spy = spies();
    const { result } = renderHook(() => usePlaceRoute());

    act(() => result.current.open('london-fields'));

    expect(spy.push).not.toHaveBeenCalled();
    // 표시를 그대로 물려줍니다. 이 자리에 어떻게 왔는지는 안 바뀌었습니다.
    // 주소에는 id의 앞 마디만 실립니다. uuid면 여덟 자리입니다.
    expect(spy.replace).toHaveBeenCalledWith({ placeSheet: true }, '', '/place/london');
  });
});

describe('시트를 닫을 때', () => {
  it('우리가 쌓은 기록이면 뒤로 가서 걷어낸다', () => {
    // 주소만 바꾸면 기록이 남아서, 나중에 뒤로가기가 닫은 시트를 되살립니다.
    start('/place/scenery', { placeSheet: true });
    const spy = spies();
    const { result } = renderHook(() => usePlaceRoute());

    act(() => result.current.close());

    expect(spy.back).toHaveBeenCalledTimes(1);
    expect(result.current.placeCode).toBeNull();
  });

  it('링크로 바로 들어왔으면 뒤로 가지 않는다', () => {
    /*
     * 이 사람에게는 /place/<id>가 도착한 첫 자리입니다. back을 부르면
     * 카톡 대화방으로 나갑니다 -- 시트를 한 번 닫았을 뿐인데 앱을 잃습니다.
     */
    start('/place/scenery');
    const spy = spies();
    const { result } = renderHook(() => usePlaceRoute());

    act(() => result.current.close());

    expect(spy.back).not.toHaveBeenCalled();
    expect(spy.replace).toHaveBeenCalledWith(null, '', '/');
    expect(result.current.placeCode).toBeNull();
  });
});

describe('뒤로가기가 왔을 때', () => {
  it('주소에서 다시 읽는다', () => {
    start('/place/scenery', { placeSheet: true });
    const { result } = renderHook(() => usePlaceRoute());

    act(() => {
      start('/');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });

    expect(result.current.placeCode).toBeNull();
  });

  it('앞으로가기로 돌아오면 그 시트를 다시 연다', () => {
    const { result } = renderHook(() => usePlaceRoute());

    act(() => {
      start('/place/scenery', { placeSheet: true });
      window.dispatchEvent(new PopStateEvent('popstate'));
    });

    expect(result.current.placeCode).toBe('scenery');

    // 표시가 기록에 붙어 있으므로 여기서 닫아도 back이 맞습니다.
    const spy = spies();
    act(() => result.current.close());
    expect(spy.back).toHaveBeenCalledTimes(1);
  });
});
