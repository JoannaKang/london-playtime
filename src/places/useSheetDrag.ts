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
const DEAD_ZONE = 8;
/** 가로가 세로의 이 배를 넘어야 "옆으로 미는 손짓"으로 봅니다. */
const HORIZONTAL_MARGIN = 1.5;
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
  /* 지금까지 내려온 거리. 손짓이 갑자기 끊겼을 때 판정에 씁니다. */
  const moved = useRef(0);
  const [offset, setOffset] = useState(0);
  const [dragging, setDragging] = useState(false);

  const finish = useCallback(() => {
    start.current = null;
    lock.current = 'undecided';
    moved.current = 0;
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
      /*
       * 분명해질 때까지 정하지 않습니다.
       *
       * 예전에는 "가로든 세로든 8px을 넘으면" 그 자리에서 둘 중 큰 쪽으로
       * 정했습니다. 그러면 아래로 미는 손가락이 처음에 옆으로 조금
       * 흔들리기만 해도(dx 9, dy 5) 그 손짓 **전체가** 가로로 굳어 죽습니다.
       * 끌어 닫기가 되었다 안 되었다 하고 패턴이 안 보이던 것이 이것이고,
       * 한 번 성공한 뒤로는 계속 되던 것은 그때부터 곧게 내렸기 때문입니다.
       *
       * 손가락은 몇 픽셀만 더 가면 어느 쪽인지 스스로 말합니다. 애매한
       * 동안에는 아무 쪽도 고르지 않고 기다립니다 -- 잘못 고르는 것보다
       * 몇 픽셀 늦게 따라가는 편이 낫습니다.
       */
      if (Math.abs(dy) >= DEAD_ZONE && Math.abs(dy) > Math.abs(dx)) {
        lock.current = 'vertical';
      } else if (Math.abs(dx) >= DEAD_ZONE && Math.abs(dx) > Math.abs(dy) * HORIZONTAL_MARGIN) {
        /*
         * 가로는 세로보다 뚜렷하게 클 때만 인정합니다. 탭을 넘기려는 손짓은
         * 원래 옆으로 확실하게 긋는 것이라 이 문턱을 쉽게 넘습니다.
         */
        lock.current = 'other';
      } else {
        return;
      }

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
    moved.current = Math.max(0, dy);
    setOffset(moved.current);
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
    /*
     * 브라우저가 손짓을 가져갔습니다(스크롤로 판단하는 등).
     *
     * 이미 닫을 만큼 내려와 있었다면 닫습니다. 사용자는 분명히 끝까지
     * 내렸는데 시트가 슬며시 제자리로 돌아가면, 그건 "안 닫혔다"가 아니라
     * "고장 났다"로 읽힙니다. 손짓을 누가 가져갔는지는 사용자 사정이
     * 아닙니다.
     */
    if (lock.current === 'vertical' && moved.current >= DISMISS_DISTANCE) {
      finish();
      onDismiss();
      return;
    }

    setOffset(0);
    finish();
  }, [finish, onDismiss]);

  return {
    handlers: { onPointerDown, onPointerMove, onPointerUp, onPointerCancel },
    offset,
    dragging,
  };
}
