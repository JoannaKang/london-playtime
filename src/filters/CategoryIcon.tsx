import { glyphPath } from '../places/categoryGlyphs';

export interface CategoryIconProps {
  iconKey: string;
  size?: number;
}

/**
 * 필터 칩에 붙는 카테고리 배지.
 *
 * 지도 핀 머리의 축소판입니다. 같은 색, 같은 그림, 같은 구조라서
 * "지도의 저 핀"과 "필터의 저 칩"이 같은 것으로 읽힙니다.
 * 필터 바가 곧 지도 범례 역할을 하게 됩니다.
 *
 * 선택 여부와 상관없이 늘 같은 모습입니다. 아이콘은 카테고리의 정체이므로
 * 상태에 따라 변하면 안 됩니다. 선택 표시는 칩 쪽에서 합니다.
 */
/**
 * 배지 지름.
 *
 * 20이었는데 그때 안쪽 글리프가 10.8 CSS px이었습니다(24 좌표계 × scale 0.54).
 * 그 크기에서 획이 가는 글리프는 획 굵기가 0.5 CSS px까지 내려가고,
 * 안티에일리어싱으로 회색이 되면서 대비가 6.43:1에서 3:1 아래로 떨어집니다.
 *
 * 실제로 재보니 dpr2 기기의 칩에서 「뮤지엄」 51%, 「베이비 클래스」 49%,
 * 「레스토랑」 52%만 3:1을 넘었습니다. 절반이 DESIGN.md 1절이 말한
 * "존재하지 않는 것"이었고, 하필 2절이 "구분의 1차 신호"로 지정한 그림입니다.
 *
 * 24로 올리면 글리프가 13.0 CSS px이 되고 같은 셋이 66/55/64%로 올라갑니다.
 * --filter-chip-h(38px) 안에 들어가므로 칩 높이는 그대로입니다.
 */
const BADGE = 24;

export function CategoryIcon({ iconKey, size = BADGE }: CategoryIconProps) {
  return (
    <svg
      className="category-icon"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      // 옆에 카테고리 이름이 이미 글자로 있습니다.
      aria-hidden="true"
      focusable="false"
    >
      {/* 테두리가 있어야 흰 칩 위에서 옅은 얼룩으로 보이지 않습니다. */}
      <circle className="category-icon__disc" cx="12" cy="12" r="10.6" strokeWidth="1.5" />
      <g className="category-icon__glyph" transform="translate(5.5 5.5) scale(0.54)">
        <path d={glyphPath(iconKey)} />
      </g>
    </svg>
  );
}
