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
export function CategoryIcon({ iconKey, size = 20 }: CategoryIconProps) {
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
