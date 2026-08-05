import { useRef, type TouchEvent } from 'react';

/**
 * 좌우로 밀어 넘기는 동작.
 *
 * 세로 스크롤과 같은 화면에서 싸웁니다. 시트는 위아래로 굴러가야 하고 탭은
 * 좌우로 넘어가야 하는데, 손가락 하나가 둘 다를 뜻할 수 있습니다.
 *
 * 두 가지로 가릅니다.
 *
 *   축 잠금   처음 몇 픽셀이 어느 쪽으로 더 갔는지 보고 한쪽으로 정합니다.
 *             한번 세로로 정해지면 그 손짓이 끝날 때까지 가로를 보지 않습니다.
 *             비스듬히 굴릴 때 탭이 제멋대로 넘어가는 것을 막습니다.
 *
 *   최소 거리 살짝 스친 것과 넘기려 한 것을 가릅니다. 짧게 잡으면 탭하다가
 *             손가락이 밀린 것까지 넘김으로 읽습니다.
 *
 * preventDefault를 부르지 않습니다. 대신 CSS에서 touch-action: pan-y로
 * "세로는 브라우저가, 가로는 우리가"를 선언합니다. 리액트의 터치 이벤트는
 * 수동(passive)으로 붙는 경우가 있어 preventDefault가 조용히 무시되는데,
 * 그러면 막은 줄 알았던 스크롤이 그대로 일어납니다.
 */

/** 어느 축인지 정하기 시작하는 거리. */
const AXIS_LOCK = 8;

/** 넘김으로 인정하는 최소 가로 거리. */
const DISTANCE = 56;

export type SwipeDirection = 1 | -1;

export interface SwipeHandlers {
  onTouchStart: (event: TouchEvent<HTMLElement>) => void;
  onTouchMove: (event: TouchEvent<HTMLElement>) => void;
  onTouchEnd: (event: TouchEvent<HTMLElement>) => void;
}

interface Gesture {
  x: number;
  y: number;
  /** 아직 안 정해졌으면 null. 'y'로 정해지면 이 손짓은 무시합니다. */
  axis: 'x' | 'y' | null;
  dx: number;
}

/**
 * @param onSwipe 1이면 왼쪽으로 민 것(다음), -1이면 오른쪽으로 민 것(이전)입니다.
 *                손가락이 가는 방향과 화면이 넘어가는 방향은 반대입니다.
 */
export function useHorizontalSwipe(onSwipe: (direction: SwipeDirection) => void): SwipeHandlers {
  const gesture = useRef<Gesture | null>(null);

  const onTouchStart = (event: TouchEvent<HTMLElement>) => {
    // 손가락이 둘이면 확대·축소입니다. 넘김으로 읽으면 사진을 키우려다
    // 탭이 바뀝니다.
    if (event.touches.length !== 1) return void (gesture.current = null);

    const touch = event.touches[0];
    gesture.current = { x: touch.clientX, y: touch.clientY, axis: null, dx: 0 };
  };

  const onTouchMove = (event: TouchEvent<HTMLElement>) => {
    const current = gesture.current;
    if (!current || event.touches.length !== 1) return;

    const touch = event.touches[0];
    current.dx = touch.clientX - current.x;
    const dy = touch.clientY - current.y;

    if (current.axis === null && Math.max(Math.abs(current.dx), Math.abs(dy)) >= AXIS_LOCK) {
      current.axis = Math.abs(current.dx) > Math.abs(dy) ? 'x' : 'y';
    }
  };

  const onTouchEnd = () => {
    const current = gesture.current;
    gesture.current = null;
    if (!current || current.axis !== 'x') return;

    if (Math.abs(current.dx) < DISTANCE) return;
    onSwipe(current.dx < 0 ? 1 : -1);
  };

  return { onTouchStart, onTouchMove, onTouchEnd };
}
