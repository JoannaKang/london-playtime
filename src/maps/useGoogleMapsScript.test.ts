import { act, renderHook, waitFor } from '@testing-library/react';
import { GoogleMapsLoadError } from './googleMapsLoader';
import { useGoogleMapsScript } from './useGoogleMapsScript';

describe('useGoogleMapsScript', () => {
  it('불러오는 동안 loading 상태로 시작한다', () => {
    const { result } = renderHook(() => useGoogleMapsScript(() => new Promise(() => {})));

    expect(result.current.status).toBe('loading');
    expect(result.current.message).toBeNull();
  });

  it('로드가 끝나면 ready가 된다', async () => {
    const { result } = renderHook(() => useGoogleMapsScript(() => Promise.resolve()));

    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(result.current.message).toBeNull();
  });

  it('키가 없으면 설정 문제임을 알리되 환경변수 이름은 노출하지 않는다', async () => {
    const load = () => Promise.reject(new GoogleMapsLoadError('missing-key', '환경변수 VITE_GOOGLE_MAPS_API_KEY 없음'));
    const { result } = renderHook(() => useGoogleMapsScript(load));

    await waitFor(() => expect(result.current.status).toBe('error'));
    expect(result.current.message).toContain('설정에 문제가 있습니다');
    expect(result.current.message).not.toContain('VITE_');
  });

  it('네트워크 문제면 확인할 것을 알려준다', async () => {
    const load = () => Promise.reject(new GoogleMapsLoadError('load-failed', '스크립트 로드 실패'));
    const { result } = renderHook(() => useGoogleMapsScript(load));

    await waitFor(() => expect(result.current.status).toBe('error'));
    expect(result.current.message).toContain('네트워크');
  });

  it('예상 못 한 오류의 원문은 사용자에게 보여주지 않는다', async () => {
    const load = () => Promise.reject(new Error('ApiTargetBlockedMapError at maps.googleapis.com'));
    const { result } = renderHook(() => useGoogleMapsScript(load));

    await waitFor(() => expect(result.current.status).toBe('error'));
    expect(result.current.message).toBe('지도를 불러오지 못했어요.');
  });

  it('스크립트는 받았지만 키가 거부되면 우리 안내를 보여준다', async () => {
    // 구글은 이 실패를 스크립트 로드 오류로 알려주지 않습니다.
    // 놓치면 우리 화면 대신 구글이 그린 회색 오류 화면이 그대로 노출됩니다.
    const { result } = renderHook(() => useGoogleMapsScript(() => Promise.resolve()));
    await waitFor(() => expect(result.current.status).toBe('ready'));

    act(() => window.gm_authFailure?.());

    expect(result.current.status).toBe('error');
    expect(result.current.message).toContain('지도 키 설정');
  });

  it('키가 거부되면 어느 주소로 들어왔는지 함께 알려준다', async () => {
    // 지도 키는 접속 주소별로 허용 목록을 둡니다. 어느 주소가 막힌 건지
    // 모르면 무엇을 등록해야 할지 알 수 없고, 모바일에서는 콘솔도 못 봅니다.
    const { result } = renderHook(() => useGoogleMapsScript(() => Promise.resolve()));
    await waitFor(() => expect(result.current.status).toBe('ready'));

    act(() => window.gm_authFailure?.());

    expect(result.current.detail).toContain(window.location.hostname);
  });

  it('키 문제가 아닌 실패에는 주소를 덧붙이지 않는다', async () => {
    const load = () => Promise.reject(new GoogleMapsLoadError('load-failed', '실패'));
    const { result } = renderHook(() => useGoogleMapsScript(load));

    await waitFor(() => expect(result.current.status).toBe('error'));
    expect(result.current.detail).toBeNull();
  });

  it('키가 거부된 뒤 다시 시도하면 상태를 되돌린다', async () => {
    const { result } = renderHook(() => useGoogleMapsScript(() => Promise.resolve()));
    await waitFor(() => expect(result.current.status).toBe('ready'));
    act(() => window.gm_authFailure?.());

    act(() => result.current.retry());

    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(result.current.message).toBeNull();
  });

  it('렌더마다 새 함수를 넘겨도 지도를 한 번만 불러온다', async () => {
    // 호출부가 인라인 함수를 넘기면 로딩과 완료가 서로를 다시 부르는
    // 무한 루프가 되기 쉽습니다. 훅이 스스로 막아야 합니다.
    const calls = vi.fn();
    const { result, rerender } = renderHook(() =>
      useGoogleMapsScript(() => {
        calls();
        return Promise.resolve();
      }),
    );

    await waitFor(() => expect(result.current.status).toBe('ready'));
    rerender();
    rerender();

    expect(result.current.status).toBe('ready');
    expect(calls).toHaveBeenCalledTimes(1);
  });

  it('다시 시도하면 새로 불러오고 성공하면 ready가 된다', async () => {
    let shouldFail = true;
    const load = vi.fn(() =>
      shouldFail ? Promise.reject(new GoogleMapsLoadError('load-failed', '실패')) : Promise.resolve(),
    );
    const { result } = renderHook(() => useGoogleMapsScript(load));

    await waitFor(() => expect(result.current.status).toBe('error'));

    shouldFail = false;
    act(() => result.current.retry());

    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(load).toHaveBeenCalledTimes(2);
    expect(result.current.message).toBeNull();
  });
});
