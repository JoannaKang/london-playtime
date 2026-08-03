import { act, renderHook } from '@testing-library/react';
import { useGeolocation } from './useGeolocation';

type SuccessFn = (position: { coords: { latitude: number; longitude: number } }) => void;
type FailureFn = (error: { code: number; PERMISSION_DENIED: number }) => void;

const PERMISSION_DENIED = 1;
const POSITION_UNAVAILABLE = 2;

const getCurrentPosition = vi.fn();

beforeEach(() => {
  getCurrentPosition.mockReset();
  vi.stubGlobal('navigator', { geolocation: { getCurrentPosition } });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

/** 브라우저가 위치를 알려준 상황을 흉내 냅니다. */
const succeedWith = (lat: number, lng: number) => {
  const onSuccess: SuccessFn = getCurrentPosition.mock.calls[0][0];
  act(() => onSuccess({ coords: { latitude: lat, longitude: lng } }));
};

const failWith = (code: number) => {
  const onFailure: FailureFn = getCurrentPosition.mock.calls[0][1];
  act(() => onFailure({ code, PERMISSION_DENIED }));
};

describe('useGeolocation', () => {
  it('화면에 들어오는 것만으로는 위치를 묻지 않는다', () => {
    renderHook(() => useGeolocation());

    // 맥락 없이 뜬 권한 창은 거부율이 높고, 거부되면 되돌리기 어렵습니다.
    expect(getCurrentPosition).not.toHaveBeenCalled();
  });

  it('요청하기 전에는 idle 상태다', () => {
    const { result } = renderHook(() => useGeolocation());

    expect(result.current.status).toBe('idle');
    expect(result.current.position).toBeNull();
  });

  it('요청하면 찾는 중으로 바뀐다', () => {
    const { result } = renderHook(() => useGeolocation());

    act(() => result.current.locate());

    expect(result.current.status).toBe('locating');
    expect(getCurrentPosition).toHaveBeenCalledTimes(1);
  });

  it('찾으면 좌표를 돌려준다', () => {
    const { result } = renderHook(() => useGeolocation());
    act(() => result.current.locate());

    succeedWith(51.5074, -0.1278);

    expect(result.current.status).toBe('ready');
    expect(result.current.position).toEqual({ lat: 51.5074, lng: -0.1278 });
  });

  it('권한을 거부하면 어떻게 되돌리는지 알려준다', () => {
    const { result } = renderHook(() => useGeolocation());
    act(() => result.current.locate());

    failWith(PERMISSION_DENIED);

    expect(result.current.status).toBe('failed');
    expect(result.current.message).toContain('브라우저 설정');
  });

  it('어느 실패든 지금 할 수 있는 다른 길을 함께 알려준다', () => {
    const { result } = renderHook(() => useGeolocation());

    // 설정에 들어갔다 오라는 말만 남으면 막다른 길입니다. 유모차를 한 손으로
    // 잡고 서 있는 사람은 대개 그냥 그만둡니다.
    for (const code of [PERMISSION_DENIED, POSITION_UNAVAILABLE]) {
      act(() => result.current.locate());
      failWith(code);
      expect(result.current.message).toContain('지도를 직접 움직여');
    }

    vi.stubGlobal('navigator', {});
    act(() => result.current.locate());
    expect(result.current.message).toContain('지도를 직접 움직여');
  });

  it('위치를 못 찾으면 다음에 할 일을 알려준다', () => {
    const { result } = renderHook(() => useGeolocation());
    act(() => result.current.locate());

    failWith(POSITION_UNAVAILABLE);

    // 거부와 달리 사용자가 설정을 고칠 문제가 아닙니다.
    expect(result.current.message).toContain('지도를 직접 움직여');
  });

  it('오래 기다리지 않도록 제한 시간을 건다', () => {
    const { result } = renderHook(() => useGeolocation());

    act(() => result.current.locate());

    expect(getCurrentPosition.mock.calls[0][2]).toMatchObject({ timeout: 8000 });
  });

  it('위치를 지원하지 않는 브라우저를 알려준다', () => {
    vi.stubGlobal('navigator', {});
    const { result } = renderHook(() => useGeolocation());

    act(() => result.current.locate());

    expect(result.current.status).toBe('failed');
    expect(result.current.message).toContain('쓸 수 없어요');
  });

  it('실패한 뒤 다시 요청할 수 있다', () => {
    const { result } = renderHook(() => useGeolocation());
    act(() => result.current.locate());
    failWith(POSITION_UNAVAILABLE);

    act(() => result.current.locate());

    expect(result.current.status).toBe('locating');
    expect(result.current.message).toBeNull();
  });
});
