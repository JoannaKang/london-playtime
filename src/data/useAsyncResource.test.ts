import { act, renderHook, waitFor } from '@testing-library/react';
import { useAsyncResource } from './useAsyncResource';

describe('useAsyncResource', () => {
  it('불러오는 동안 loading 상태로 시작한다', () => {
    const { result } = renderHook(() => useAsyncResource(() => new Promise<number>(() => {})));

    expect(result.current.status).toBe('loading');
    expect(result.current.data).toBeNull();
  });

  it('성공하면 받은 값을 담고 ready가 된다', async () => {
    const { result } = renderHook(() => useAsyncResource(() => Promise.resolve(['a', 'b'])));

    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(result.current.data).toEqual(['a', 'b']);
    expect(result.current.error).toBeNull();
  });

  it('실패하면 원인을 그대로 전달한다', async () => {
    const cause = new Error('연결 실패');
    const { result } = renderHook(() => useAsyncResource(() => Promise.reject(cause)));

    await waitFor(() => expect(result.current.status).toBe('error'));
    expect(result.current.error).toBe(cause);
  });

  it('렌더마다 새 함수를 넘겨도 한 번만 불러온다', async () => {
    const calls = vi.fn();
    const { result, rerender } = renderHook(() =>
      useAsyncResource(() => {
        calls();
        return Promise.resolve('결과');
      }),
    );

    await waitFor(() => expect(result.current.status).toBe('ready'));
    rerender();
    rerender();

    expect(calls).toHaveBeenCalledTimes(1);
    expect(result.current.status).toBe('ready');
  });

  it('다시 시도하면 새로 불러온다', async () => {
    let shouldFail = true;
    const load = vi.fn(() => (shouldFail ? Promise.reject(new Error('실패')) : Promise.resolve('성공')));
    const { result } = renderHook(() => useAsyncResource(load));

    await waitFor(() => expect(result.current.status).toBe('error'));

    shouldFail = false;
    act(() => result.current.retry());

    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(result.current.data).toBe('성공');
    expect(result.current.error).toBeNull();
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('다시 불러오는 동안에도 이전 값을 유지한다', async () => {
    let value = '첫 번째';
    const { result } = renderHook(() => useAsyncResource(() => Promise.resolve(value)));
    await waitFor(() => expect(result.current.data).toBe('첫 번째'));

    value = '두 번째';
    act(() => result.current.retry());

    // 화면이 잠깐 비었다가 다시 차면 깜빡입니다. 이전 값을 그대로 둡니다.
    expect(result.current.data).toBe('첫 번째');
    await waitFor(() => expect(result.current.data).toBe('두 번째'));
  });
});
