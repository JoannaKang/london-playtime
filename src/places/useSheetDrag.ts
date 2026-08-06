import { useCallback, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';

/**
 * 시트를 아래로 끌어 닫습니다.
 *
 * 닫는 길이 X 버튼 하나뿐이면, 그 버튼을 못 찾은 사람에게는 닫는 길이
 * 없는 것과 같습니다. 바텀시트를 아래로 미는 것은 배워서 아는 것이 아니라
 * 폰을 쓰는 사람이 이미 하고 있는 손짓입니다.
 *
 * ---- 가로로 미는 것과 다투지 않습니다 ----
 *
 * 시트 안에는 탭을 넘기는 가로 밀기가 이미 있습니다. 처음 몇 픽셀에서
 * 어느 쪽이 큰지 보고 세로가 이길 때만 시트를 끕니다. 한 번 정하면
 * 그 손짓이 끝날 때까지 안 바꿉니다 -- 도중에 바뀌면 시트가 따라오다
 * 멈추고 탭이 넘어가는, 아무도 의도하지 않은 일이 생깁니다.
 *
 * ---- 얼마나 끌어야 닫히는가 ----
 *
 * 거리와 속도를 둘 다 봅니다. 천천히 끌어내리는 사람은 끝까지 내려야
 * 닫히고, 툭 튕기는 사람은 조금만 움직여도 닫힙니다. 거리만 보면 빠른
 * 손짓이 무시되고, 속도만 보면 천천히 확실하게 내린 것이 안 닫힙니다.
 */

/** 이만큼 움직이기 전에는 어느 쪽 손짓인지 정하지 않습니다. */
const DEAD_ZONE = 6;
/** 천천히 끌 때 닫히는 거리. */
const DISMISS_DISTANCE = 96;
/** 툭 튕겼을 때 닫히는 속도(px/ms). */
const DISMISS_VELOCITY = 0.5;

export interface SheetDrag {
  /** 시트 뿌리에 그대로 펼쳐 붙입니다. */
  handlers: {
    onPointerDown: (event: ReactPointerEvent<HTMLElement>) => void;
    onPointerMove: (event: ReactPointerEvent<HTMLElement>) => void;
    onPointerUp: (event: ReactPointerEvent<HTMLElement>) => void;
    onPointerCancel: (event: ReactPointerEvent<HTMLElement>) => void;
  };
  /** 끌린 거리(px). 위로는 안 끌리므로 늘 0 이상입니다. */
  offset: number;
  /** 끄는 중. 참이면 전이를 꺼서 손가락을 그대로 따라갑니다. */
  dragging: boolean;
}

export interface SheetDragOptions {
  onDismiss: () => void;
  /**
   * 지금 끌기 시작해도 되는지.
   *
   * 시트가 스크롤돼 있으면 스크롤이 먼저입니다. 글을 읽다가 위로 올리려던
   * 손짓이 시트를 닫아버리면 읽던 자리를 잃습니다.
   */
  canStart?: (event: ReactPointerEvent<HTMLElement>) => boolean;
}

type Lock = 'undecided' | 'vertical' | 'other';

export function useSheetDrag({ onDismiss, canStart }: SheetDragOptions): SheetDrag {
  const start = useRef<{ x: number; y: number; at: number } | null>(null);
  const lock = useRef<Lock>('undecided');
  const [offset, setOffset] = useState(0);
  const [dragging, setDragging] = useState(false);

  const finish = useCallback(() => {
    start.current = null;
    lock.current = 'undecided';
    setDragging(false);
  }, []);

  const onPointerDown = useCallback(
    (event: ReactPointerEvent<HTMLElement>) => {
      /*
       * 두 손가락 이상은 지도 조작입니다. 시트가 가로챌 일이 아닙니다.
       *
       * false일 때만 물러납니다. 값이 아예 없는 환경(jsdom 등)에서 !을
       * 쓰면 모든 손짓이 두 번째 손가락으로 취급되어 끌기가 통째로 죽습니다.
       */
      if (event.isPrimary === false) return;
      if (canStart && !canStart(event)) return;

      start.current = { x: event.clientX, y: event.clientY, at: event.timeStamp };
      lock.current = 'undecided';
    },
    [canStart],
  );

  const onPointerMove = useCallback((event: ReactPointerEvent<HTMLElement>) => {
    const from = start.current;
    if (!from) return;

    const dx = event.clientX - from.x;
    const dy = event.clientY - from.y;

    if (lock.current === 'undecided') {
      if (Math.abs(dx) < DEAD_ZONE && Math.abs(dy) < DEAD_ZONE) return;
      lock.current = Math.abs(dy) > Math.abs(dx) ? 'vertical' : 'other';
      if (lock.current === 'vertical') {
        setDragging(true);
        /*
         * 손가락이 시트 밖으로 나가도 계속 따라옵니다. 없으면 시트 경계를
         * 넘는 순간 끌기가 끊겨 시트가 중간에서 멈춥니다.
         */
        event.currentTarget.setPointerCapture?.(event.pointerId);
      }
    }

    if (lock.current !== 'vertical') return;
    // 위로는 안 끌립니다. 시트는 이미 제 높이만큼 차 있습니다.
    setOffset(Math.max(0, dy));
  }, []);

  const onPointerUp = useCallback(
    (event: ReactPointerEvent<HTMLElement>) => {
      const from = start.current;
      if (!from || lock.current !== 'vertical') {
        finish();
        return;
      }

      const dy = Math.max(0, event.clientY - from.y);
      const elapsed = Math.max(1, event.timeStamp - from.at);

      if (dy >= DISMISS_DISTANCE || dy / elapsed >= DISMISS_VELOCITY) {
        /*
         * 끌린 자리를 그대로 둡니다. 0으로 되돌리면 닫히는 표시가 붙기
         * 전 한 프레임 동안 시트가 제자리로 튀었다가 다시 내려갑니다.
         */
        finish();
        onDismiss();
        return;
      }

      // 모자라면 제자리로. 전이가 켜져 있어서 미끄러져 올라옵니다.
      setOffset(0);
      finish();
    },
    [finish, onDismiss],
  );

  const onPointerCancel = useCallback(() => {
    // 브라우저가 손짓을 가져갔습니다(스크롤 등). 끌던 것은 없던 일로.
    setOffset(0);
    finish();
  }, [finish]);

  return {
    handlers: { onPointerDown, onPointerMove, onPointerUp, onPointerCancel },
    offset,
    dragging,
  };
}
