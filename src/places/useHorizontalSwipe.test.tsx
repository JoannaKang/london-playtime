import { fireEvent, render, screen } from '@testing-library/react';
import { useHorizontalSwipe, type SwipeDirection } from './useHorizontalSwipe';

function Board({ onSwipe }: { onSwipe: (direction: SwipeDirection) => void }) {
  const swipe = useHorizontalSwipe(onSwipe);
  return (
    <div data-testid="board" {...swipe}>
      내용
    </div>
  );
}

/** 손가락 하나가 지나간 자리를 그대로 흉내 냅니다. */
const point = (x: number, y: number) => ({ touches: [{ clientX: x, clientY: y }] });

const swipeOver = (
  path: [number, number][],
  { fingers = 1 }: { fingers?: number } = {},
): ReturnType<typeof vi.fn> => {
  const onSwipe = vi.fn();
  render(<Board onSwipe={onSwipe} />);
  const board = screen.getByTestId('board');

  const [start, ...rest] = path;
  const startEvent =
    fingers === 1
      ? point(start[0], start[1])
      : { touches: [{ clientX: start[0], clientY: start[1] }, { clientX: 0, clientY: 0 }] };

  fireEvent.touchStart(board, startEvent);
  for (const [x, y] of rest) fireEvent.touchMove(board, point(x, y));
  fireEvent.touchEnd(board);

  return onSwipe;
};

describe('useHorizontalSwipe', () => {
  it('왼쪽으로 충분히 밀면 다음으로 넘긴다', () => {
    const onSwipe = swipeOver([
      [200, 400],
      [160, 402],
      [100, 404],
    ]);

    // 손가락이 왼쪽으로 가면 화면은 다음 것을 보여줍니다.
    expect(onSwipe).toHaveBeenCalledWith(1);
  });

  it('오른쪽으로 충분히 밀면 이전으로 넘긴다', () => {
    const onSwipe = swipeOver([
      [100, 400],
      [140, 398],
      [200, 396],
    ]);

    expect(onSwipe).toHaveBeenCalledWith(-1);
  });

  it('살짝 스친 것은 넘김으로 보지 않는다', () => {
    const onSwipe = swipeOver([
      [200, 400],
      [180, 400],
    ]);

    // 탭하다가 손가락이 밀린 것까지 넘김으로 읽으면, 누를 때마다 탭이 바뀝니다.
    expect(onSwipe).not.toHaveBeenCalled();
  });

  it('세로로 굴리면 가로로 밀렸어도 넘기지 않는다', () => {
    const onSwipe = swipeOver([
      [200, 400],
      [196, 360],
      [120, 200],
    ]);

    // 처음 몇 픽셀이 세로였으므로 이 손짓은 스크롤입니다. 비스듬히 굴릴 때
    // 탭이 제멋대로 넘어가는 것을 막습니다.
    expect(onSwipe).not.toHaveBeenCalled();
  });

  it('세로로 정해진 뒤에는 가로로 크게 움직여도 바뀌지 않는다', () => {
    const onSwipe = swipeOver([
      [200, 400],
      [200, 360],
      [40, 355],
    ]);

    // 축을 한 번만 정하는 이유입니다. 매 순간 다시 재면 스크롤 도중에
    // 손가락이 휘는 순간 탭이 넘어갑니다.
    expect(onSwipe).not.toHaveBeenCalled();
  });

  it('손가락이 둘이면 넘기지 않는다', () => {
    const onSwipe = swipeOver(
      [
        [200, 400],
        [100, 400],
      ],
      { fingers: 2 },
    );

    // 확대·축소입니다. 사진을 키우려다 탭이 바뀌면 안 됩니다.
    expect(onSwipe).not.toHaveBeenCalled();
  });

  it('움직이지 않고 떼면 아무 일도 없다', () => {
    const onSwipe = swipeOver([[200, 400]]);

    expect(onSwipe).not.toHaveBeenCalled();
  });

  it('한 손짓이 끝나면 다음 손짓에 남지 않는다', () => {
    const onSwipe = vi.fn();
    render(<Board onSwipe={onSwipe} />);
    const board = screen.getByTestId('board');

    fireEvent.touchStart(board, point(200, 400));
    fireEvent.touchMove(board, point(100, 400));
    fireEvent.touchEnd(board);
    expect(onSwipe).toHaveBeenCalledTimes(1);

    // 시작 없이 끝만 오는 경우입니다. 앞 손짓의 거리가 남아 있으면
    // 손대지 않았는데 한 번 더 넘어갑니다.
    fireEvent.touchEnd(board);
    expect(onSwipe).toHaveBeenCalledTimes(1);
  });
});
