import { useState } from 'react';
import type { FilterChip } from './filterChips';
import './AttributeFilterBar.css';

export interface AttributeFilterBarProps {
  /** 지금 고른 카테고리에서 그릴 칩. 빈 배열이면 줄을 안 그립니다. */
  chips: FilterChip[];
  /** 켜둔 칩의 id. */
  selected: string[];
  /**
   * 이 칩을 켜면 몇 곳이 남는지.
   *
   * 세는 일을 여기서 안 합니다. 무엇을 모수로 삼을지(카테고리까지만 걸러진
   * 목록이고 지도에 보이는 범위가 아닙니다)는 화면 바깥의 판단입니다.
   */
  countOf: (chip: FilterChip) => number;
  onChange: (ids: string[]) => void;
}

/**
 * 속성 필터 칩 줄.
 *
 * 카테고리 칩 줄 아래에 붙고, 카테고리를 골랐을 때만 나타납니다.
 *
 * **가로 스크롤하지 않습니다.** 카테고리 줄은 여덟 개짜리 고정 목록이라
 * 미는 것이 자연스럽지만(목록이 안 바뀌니 배울 수 있습니다) 이 줄은 방금
 * 나타났고 카테고리마다 다릅니다. 배울 수 없는 줄에서 반쯤 잘린 칩은
 * 목록이 아니라 고장으로 읽힙니다. 대신 정의 쪽에서 칩 수를 묶어둡니다
 * (`filterChips.test.ts`의 폭 예산).
 */
export function AttributeFilterBar({
  chips,
  selected,
  countOf,
  onChange,
}: AttributeFilterBarProps) {
  /*
   * 들어오는 동안 손가락을 막습니다.
   *
   * 이 줄이 생기면 카테고리 줄이 그만큼 위로 올라가고, **방금 「카페」를
   * 눌렀던 자리에 속성 칩이 들어옵니다.** 손가락이 아직 안 떨어졌거나 두 번
   * 누르는 사람에게는 누른 적 없는 칩이 켜집니다.
   *
   * 애니메이션이 끝나는 것으로 풉니다. 타이머를 두면 CSS의 길이와 여기
   * 숫자가 따로 놀고, 언젠가 한쪽만 바뀝니다.
   */
  const [entering, setEntering] = useState(true);

  if (chips.length === 0) return null;

  const counts = new Map(chips.map((chip) => [chip.id, countOf(chip)]));
  /*
   * 켠 것도 없고 걸릴 곳도 없으면 줄을 안 그립니다. 값이 하나도 안 쌓인
   * 분류에서 실제로 벌어지는 상태인데, 전부 못 누르는 칩만 있는 띠는
   * 지도만 가립니다. 켜둔 것이 있으면 결과가 0이어도 그립니다 -- 끄러
   * 돌아올 자리가 있어야 합니다.
   */
  if (selected.length === 0 && chips.every((chip) => counts.get(chip.id) === 0)) return null;

  const toggle = (id: string) =>
    onChange(selected.includes(id) ? selected.filter((one) => one !== id) : [...selected, id]);

  return (
    <nav
      className={`attribute-filter${entering ? ' attribute-filter--entering' : ''}`}
      aria-label="속성 필터"
      onAnimationEnd={() => setEntering(false)}
    >
      <ul className="attribute-filter__list">
        {chips.map((chip) => {
          const count = counts.get(chip.id) ?? 0;
          const on = selected.includes(chip.id);
          // 켜져 있으면 결과가 0이어도 끌 수 있어야 합니다.
          const dead = count === 0 && !on;

          return (
            <li key={chip.id} className="attribute-filter__item">
              <button
                type="button"
                className="attribute-filter__chip"
                /*
                 * 못 누르는 칩에 disabled를 쓰지 않습니다. 탭 순서에서 빠져
                 * 키보드·스위치 사용자에게는 그 칩이 아예 없는 것이 되는데,
                 * 「0건」은 부재가 아니라 정보입니다. 물어볼 수 있는 질문이
                 * 무엇인지는 들려야 합니다.
                 *
                 * 누를 수 없는 것에 aria-pressed를 함께 붙이지도 않습니다.
                 * 「토글, 안 눌림, 사용 안 함」이 잇따라 읽힙니다.
                 */
                {...(dead ? { 'aria-disabled': true } : { 'aria-pressed': on })}
                // 「에어컨 12」로만 읽히면 에어컨 대수로 들립니다.
                aria-label={dead ? `${chip.label}, 확인된 곳 없음` : `${chip.label}, ${count}곳`}
                onClick={dead ? undefined : () => toggle(chip.id)}
              >
                {/*
                  자리는 세 상태 모두 잡아둡니다. 고를 때 폭이 늘면 옆 칩이
                  밀려서, 하나 고르고 그 옆을 누르려던 손가락이 빗나갑니다.
                */}
                <svg
                  className="attribute-filter__check"
                  viewBox="0 0 14 14"
                  aria-hidden="true"
                  focusable="false"
                >
                  <path d="M2.5 7.5 5.5 10.5 11.5 3.5" />
                </svg>
                {chip.label}
                <span className="attribute-filter__count" aria-hidden="true">
                  {count}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
