import { useRef, type KeyboardEvent } from 'react';

/**
 * 라디오 묶음의 방향키 조작.
 *
 * role="radiogroup"을 선언해놓고 이걸 붙이지 않으면 선언과 동작이 어긋납니다.
 * 스크린 리더는 "라디오 버튼, 3개 중 1번째"라고 안내하는데 정작 방향키는
 * 아무 일도 하지 않고, Tab이 답을 하나하나 다 밟습니다. 답이 다섯 개인 칸이
 * 섞인 폼에서는 Tab만으로 아래까지 내려가는 데 수십 번이 걸립니다.
 *
 * 그래서 두 가지를 함께 합니다.
 *
 *   방향키   — 선택과 포커스를 함께 옮깁니다. 라디오는 포커스가 곧 선택입니다.
 *   tabIndex — 고른 답만 0, 나머지는 -1. 묶음 전체가 Tab 한 번에 들어오고
 *              나갑니다. 이걸 roving tabindex라고 부릅니다.
 *
 * 가로와 세로를 모두 받는 이유는 두 컴포넌트의 배치가 다르기 때문입니다.
 * 예/아니오는 가로로 셋, 목록은 세로로 넷입니다. 쓰는 사람이 배치를 보고
 * 누를 방향을 정하지, 어느 키가 유효한지 외우고 있지 않습니다.
 */

const STEP: Record<string, number> = {
  ArrowRight: 1,
  ArrowDown: 1,
  ArrowLeft: -1,
  ArrowUp: -1,
};

export interface RadioKeys {
  /** 묶음을 감싼 요소에 답니다. 이 안의 [role="radio"]를 찾습니다. */
  ref: React.RefObject<HTMLDivElement>;
  onKeyDown: (event: KeyboardEvent<HTMLDivElement>) => void;
}

/**
 * @param onSelect 옮겨간 자리의 순번을 받습니다. 화면에 그린 답 순서와 같습니다.
 * @param role 묶음 안에서 찾을 역할. 탭도 방향키 규칙이 라디오와 같습니다 —
 *             포커스가 곧 선택이고, 묶음 전체가 Tab 한 번에 들어오고 나갑니다.
 */
export function useRadioKeys(
  onSelect: (index: number) => void,
  role: 'radio' | 'tab' = 'radio',
): RadioKeys {
  const ref = useRef<HTMLDivElement>(null);

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = STEP[event.key];
    if (step === undefined || !ref.current) return;

    const radios = Array.from(ref.current.querySelectorAll<HTMLElement>(`[role="${role}"]`));
    const current = radios.indexOf(document.activeElement as HTMLElement);
    // 묶음 안에 있지만 라디오가 아닌 곳에서 누른 경우입니다. 가로채지 않습니다.
    if (current === -1) return;

    // 방향키로 화면이 스크롤되면 고르는 동안 칸이 시야 밖으로 나갑니다.
    event.preventDefault();

    // 끝에서 한 번 더 누르면 반대쪽 끝으로 돕니다. 답이 셋뿐이라 되돌아가려고
    // 반대 방향을 세 번 누르는 것보다 한 번 더 누르는 쪽이 짧습니다.
    const next = (current + step + radios.length) % radios.length;
    radios[next].focus();
    onSelect(next);
  };

  return { ref, onKeyDown };
}
