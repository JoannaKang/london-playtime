import { act, renderHook } from '@testing-library/react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { useSheetDrag } from './useSheetDrag';

/** 손가락 하나가 만드는 사건 하나. */
const at = (x: number, y: number, time = 0): ReactPointerEvent<HTMLElement> =>
  ({
    isPrimary: true,
    pointerId: 1,
    clientX: x,
    clientY: y,
    timeStamp: time,
    currentTarget: { setPointerCapture: () => {} },
  }) as unknown as ReactPointerEvent<HTMLElement>;

describe('useSheetDrag', () => {
  it('아래로 끌면 그만큼 따라온다', () => {
    const { result } = renderHook(() => useSheetDrag({ onDismiss: vi.fn() }));

    act(() => result.current.handlers.onPointerDown(at(100, 100)));
    act(() => result.current.handlers.onPointerMove(at(100, 140)));

    expect(result.current.offset).toBe(40);
    // 끄는 동안에는 전이를 꺼야 손가락을 그대로 따라옵니다.
    expect(result.current.dragging).toBe(true);
  });

  it('위로는 끌리지 않는다', () => {
    const { result } = renderHook(() => useSheetDrag({ onDismiss: vi.fn() }));

    act(() => result.current.handlers.onPointerDown(at(100, 100)));
    act(() => result.current.handlers.onPointerMove(at(100, 60)));

    // 시트는 이미 제 높이만큼 차 있습니다. 위로 끌 자리가 없습니다.
    expect(result.current.offset).toBe(0);
  });

  it('충분히 내리면 닫는다', () => {
    const onDismiss = vi.fn();
    const { result } = renderHook(() => useSheetDrag({ onDismiss }));

    act(() => result.current.handlers.onPointerDown(at(100, 100, 0)));
    // 느리게 내립니다. 속도로는 안 닫히고 거리로 닫혀야 합니다.
    act(() => result.current.handlers.onPointerMove(at(100, 300, 900)));
    act(() => result.current.handlers.onPointerUp(at(100, 300, 900)));

    expect(onDismiss).toHaveBeenCalled();
  });

  it('조금 내리다 놓으면 제자리로 돌아온다', () => {
    const onDismiss = vi.fn();
    const { result } = renderHook(() => useSheetDrag({ onDismiss }));

    act(() => result.current.handlers.onPointerDown(at(100, 100, 0)));
    act(() => result.current.handlers.onPointerMove(at(100, 140, 800)));
    act(() => result.current.handlers.onPointerUp(at(100, 140, 800)));

    expect(onDismiss).not.toHaveBeenCalled();
    expect(result.current.offset).toBe(0);
    expect(result.current.dragging).toBe(false);
  });

  it('툭 튕기면 조금만 움직여도 닫는다', () => {
    const onDismiss = vi.fn();
    const { result } = renderHook(() => useSheetDrag({ onDismiss }));

    act(() => result.current.handlers.onPointerDown(at(100, 100, 0)));
    // 40px을 50ms에 = 0.8px/ms. 거리로는 모자라지만 손짓은 분명합니다.
    act(() => result.current.handlers.onPointerMove(at(100, 140, 50)));
    act(() => result.current.handlers.onPointerUp(at(100, 140, 50)));

    expect(onDismiss).toHaveBeenCalled();
  });

  it('가로로 밀면 시트는 가만히 있는다', () => {
    const onDismiss = vi.fn();
    const { result } = renderHook(() => useSheetDrag({ onDismiss }));

    act(() => result.current.handlers.onPointerDown(at(100, 100)));
    act(() => result.current.handlers.onPointerMove(at(180, 110)));

    /*
     * 탭을 넘기는 손짓입니다. 세로가 조금 섞여 있다고 시트가 따라오면
     * 탭이 넘어가면서 시트도 흔들립니다.
     */
    expect(result.current.offset).toBe(0);
    expect(result.current.dragging).toBe(false);
  });

  it('한 번 가로로 정해지면 도중에 세로로 바뀌지 않는다', () => {
    const { result } = renderHook(() => useSheetDrag({ onDismiss: vi.fn() }));

    act(() => result.current.handlers.onPointerDown(at(100, 100)));
    act(() => result.current.handlers.onPointerMove(at(180, 110)));
    act(() => result.current.handlers.onPointerMove(at(180, 260)));

    // 손짓 하나의 뜻이 도중에 바뀌면 화면이 따라오다 멈춥니다.
    expect(result.current.offset).toBe(0);
  });

  it('끌 수 없는 자리에서 시작하면 아무 일도 없다', () => {
    const { result } = renderHook(() =>
      useSheetDrag({ onDismiss: vi.fn(), canStart: () => false }),
    );

    act(() => result.current.handlers.onPointerDown(at(100, 100)));
    act(() => result.current.handlers.onPointerMove(at(100, 300)));

    // 스크롤된 시트에서 위로 올리려던 손짓이 시트를 닫으면 읽던 자리를 잃습니다.
    expect(result.current.offset).toBe(0);
  });

  it('브라우저가 손짓을 가져가면 제자리로 돌아온다', () => {
    const { result } = renderHook(() => useSheetDrag({ onDismiss: vi.fn() }));

    act(() => result.current.handlers.onPointerDown(at(100, 100)));
    act(() => result.current.handlers.onPointerMove(at(100, 160)));
    act(() => result.current.handlers.onPointerCancel(at(100, 160)));

    // 끌다 만 자리에 시트가 걸린 채 남으면 안 됩니다.
    expect(result.current.offset).toBe(0);
    expect(result.current.dragging).toBe(false);
  });

  it('처음에 옆으로 흔들려도 아래로 가면 따라온다', () => {
    const onDismiss = vi.fn();
    const { result } = renderHook(() => useSheetDrag({ onDismiss }));

    act(() => result.current.handlers.onPointerDown(at(100, 100, 0)));
    /*
     * 손가락을 아래로 미는 첫 순간은 대개 이렇게 애매합니다. 예전에는
     * 여기서 "가로"로 굳어 그 손짓 전체가 죽었습니다 -- 끌어 닫기가
     * 되었다 안 되었다 하던 원인입니다.
     */
    act(() => result.current.handlers.onPointerMove(at(107, 106, 30)));
    expect(result.current.dragging).toBe(false);

    // 몇 픽셀만 더 가면 손가락이 스스로 말합니다.
    act(() => result.current.handlers.onPointerMove(at(112, 260, 200)));

    expect(result.current.dragging).toBe(true);
    expect(result.current.offset).toBe(160);
  });

  it('애매한 동안에는 아무 쪽도 고르지 않는다', () => {
    const { result } = renderHook(() => useSheetDrag({ onDismiss: vi.fn() }));

    act(() => result.current.handlers.onPointerDown(at(100, 100)));
    act(() => result.current.handlers.onPointerMove(at(106, 105)));

    // 잘못 고르는 것보다 몇 픽셀 늦게 따라가는 편이 낫습니다.
    expect(result.current.dragging).toBe(false);
    expect(result.current.offset).toBe(0);
  });

  it('브라우저가 가져가도 이미 충분히 내렸으면 닫는다', () => {
    const onDismiss = vi.fn();
    const { result } = renderHook(() => useSheetDrag({ onDismiss }));

    act(() => result.current.handlers.onPointerDown(at(100, 100, 0)));
    act(() => result.current.handlers.onPointerMove(at(100, 300, 900)));
    act(() => result.current.handlers.onPointerCancel(at(100, 300, 900)));

    /*
     * 사용자는 분명히 끝까지 내렸습니다. 시트가 슬며시 제자리로 돌아가면
     * "안 닫혔다"가 아니라 "고장 났다"로 읽힙니다.
     */
    expect(onDismiss).toHaveBeenCalled();
  });

  it('손가락 둘이면 끌지 않는다', () => {
    const { result } = renderHook(() => useSheetDrag({ onDismiss: vi.fn() }));
    const second = { ...at(100, 100), isPrimary: false } as ReactPointerEvent<HTMLElement>;

    act(() => result.current.handlers.onPointerDown(second));
    act(() => result.current.handlers.onPointerMove(at(100, 300)));

    // 두 손가락은 지도 조작입니다.
    expect(result.current.offset).toBe(0);
  });
});
