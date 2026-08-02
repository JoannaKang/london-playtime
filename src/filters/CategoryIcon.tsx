import { glyphPath } from '../places/categoryGlyphs';

export interface CategoryIconProps {
  iconKey: string;
  size?: number;
}

/**
 * 필터 칩에 붙는 카테고리 배지.
 *
 * 지도 핀과 **같은 그림**을 씁니다. 그래야 "지도의 저 보라색 건물 핀"과
 * "필터의 저 보라색 건물 칩"이 같은 것이라는 연결이 생깁니다.
 * 필터 바가 곧 지도 범례 역할을 하게 됩니다.
 *
 * 색각 이상에서는 카테고리 색끼리 사실상 구분되지 않으므로, 사용자는
 * 여기서 "어떤 그림이 어떤 카테고리인지" 배우고 지도에서 그 그림을 찾습니다.
 *
 * 색은 부모가 --chip-color로 넘깁니다. 선택되면 배경과 그림이 뒤집힙니다.
 */
export function CategoryIcon({ iconKey, size = 22 }: CategoryIconProps) {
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
      <circle className="category-icon__disc" cx="12" cy="12" r="12" />
      <g className="category-icon__glyph" transform="translate(4.8 4.8) scale(0.6)">
        <path d={glyphPath(iconKey)} />
      </g>
    </svg>
  );
}
