import { useEffect, useState } from 'react';

/**
 * 시트가 사라지는 동안 화면에 남겨둡니다.
 *
 * 나가는 애니메이션에는 붙잡을 것이 없다는 문제가 있습니다. 고른 장소가
 * null이 되는 순간 리액트는 시트를 DOM에서 들어내고, 없는 요소는 미끄러질
 * 수 없습니다. 그래서 값이 사라진 뒤에도 잠깐 마지막 값을 들고 있습니다.
 *
 * ---- 왜 animationend를 안 쓰는가 ----
 *
 * 애니메이션이 끝나면 닫는 방식이 더 정확해 보이지만, 그건 애니메이션이
 * **반드시 돈다**는 가정 위에 섭니다. 움직임을 줄여달라고 한 사람에게는
 * 애니메이션을 안 그리므로 그 신호가 영영 안 옵니다. 그러면 시트가 닫히지
 * 않습니다 -- 움직임이 없는 것보다 훨씬 나쁩니다.
 *
 * 시간으로 재면 최악이 "조금 늦게 닫힘"입니다. 실패하는 방향이 다릅니다.
 *
 * ---- 닫는 길이 하나가 아닙니다 ----
 *
 * 닫기 버튼만 있는 게 아니라, 필터에서 그 카테고리가 빠지거나 목록을 다시
 * 받으면서 사라지기도 합니다. 그래서 "닫기를 눌렀는가"가 아니라 "값이
 * 없어졌는가"로 봅니다. 어느 길로 없어졌든 나가는 모습은 같습니다.
 */
export interface SheetExit<T> {
  /** 지금 그릴 것. 나가는 중이면 마지막 값이 그대로 남아 있습니다. */
  shown: T | null;
  /** 나가는 중인지. 화면은 이걸로 나가는 애니메이션을 겁니다. */
  closing: boolean;
}

/**
 * 나가는 데 걸리는 시간.
 *
 * `--dur-panel`과 같은 값이어야 합니다. 여기가 짧으면 미처 나가기 전에
 * 요소가 사라지고, 길면 다 나간 자리가 빈 채로 남습니다. 둘이 어긋나는 것을
 * useSheetExit.test.ts가 막습니다 -- CSS는 TS 상수를 못 읽어서 한쪽만
 * 바뀌기 쉬운 자리입니다.
 */
export const SHEET_EXIT_MS = 200;

export function useSheetExit<T>(current: T | null, ms: number = SHEET_EXIT_MS): SheetExit<T> {
  const [shown, setShown] = useState<T | null>(current);
  const [closing, setClosing] = useState(false);

  useEffect(() => {
    /*
     * 값이 있으면 그대로 그립니다. 나가던 중에 다른 핀을 누른 경우도
     * 여기로 옵니다 -- 아래 정리 함수가 타이머를 먼저 걷어내므로, 나가다 만
     * 시트가 새 장소를 들고 다시 들어옵니다.
     */
    if (current !== null) {
      setShown(current);
      setClosing(false);
      return;
    }

    // 처음부터 아무것도 없었으면 나갈 것도 없습니다.
    if (shown === null) return;

    setClosing(true);
    const timer = setTimeout(() => {
      setShown(null);
      setClosing(false);
    }, ms);

    return () => clearTimeout(timer);
  }, [current, ms, shown]);

  /*
   * current가 null이 된 첫 렌더에서는 shown이 아직 옛 값입니다. 그래서
   * 시트가 한 프레임도 깜빡이지 않고, 바로 다음 렌더에서 closing이 붙습니다.
   */
  return { shown, closing };
}
