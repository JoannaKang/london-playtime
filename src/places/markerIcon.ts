import type { Category } from '../shared/taxonomy';
import { glyphPath } from './categoryGlyphs';
import { GLYPH_TRANSFORM, PIN_BODY_PATH, PIN_TIP, PIN_VIEWBOX } from './pinShapes';

/**
 * 카테고리 정의를 지도 마커 그림으로 바꿉니다.
 *
 * 마커에 SVG path 하나만 넘기면 핀 안에 아이콘을 겹칠 수 없어서, SVG 이미지
 * 전체를 넘깁니다. 문자열을 만들고 브라우저가 파싱하는 비용이 있지만
 * 카테고리와 선택 여부의 조합만큼(열 개 남짓)만 만들어 재사용하므로,
 * 장소가 수백 곳이어도 만들어지는 그림은 그대로입니다.
 *
 * 매핑 키가 카테고리 slug가 아니라 iconKey·colorToken입니다. 그래서 운영 중
 * `slug: 'bakery', iconKey: 'cup', colorToken: 'category-cafe'` 같은 카테고리를
 * DB에 넣으면 배포 없이 곧바로 카페와 같은 핀으로 그려집니다.
 */

const BASE_HEIGHT = 48;
/** 선택된 핀. 면적으로 1.69배라 눈에 띄면서 다른 핀을 밀어내지 않습니다. */
const SELECTED_HEIGHT = 62.4;

const OUTLINE_COLOR = '#fffcf7';
const GLYPH_COLOR = '#fffcf7';

/**
 * CSS가 아직 안 붙은 환경(테스트 등)을 위한 최후의 값입니다.
 * 색의 진실의 출처는 index.css의 --category-* 토큰이지 이 상수가 아닙니다.
 */
const LAST_RESORT_COLOR = '#566270';

const colorCache = new Map<string, string>();
const iconCache = new Map<string, google.maps.Icon>();

export function markerIcon(category: Category | undefined, selected: boolean): google.maps.Icon {
  const iconKey = category?.iconKey ?? '';
  const color = readColorToken(category?.colorToken);
  const cacheKey = `${iconKey}|${color}|${selected}`;

  const cached = iconCache.get(cacheKey);
  if (cached) return cached;

  const height = selected ? SELECTED_HEIGHT : BASE_HEIGHT;
  const width = (height * PIN_VIEWBOX.width) / PIN_VIEWBOX.height;

  const icon: google.maps.Icon = {
    url: toDataUri(buildSvg(iconKey, color, selected)),
    scaledSize: new google.maps.Size(width, height),
    // 핀 끝이 그림 안에서 차지하는 비율은 배율과 무관하게 같습니다.
    // 그래서 확대해도 실제 좌표가 움직이지 않습니다.
    anchor: new google.maps.Point(
      (width * PIN_TIP.x) / PIN_VIEWBOX.width,
      (height * PIN_TIP.y) / PIN_VIEWBOX.height,
    ),
  };

  iconCache.set(cacheKey, icon);
  return icon;
}

function buildSvg(iconKey: string, color: string, selected: boolean): string {
  // 흰 테두리는 대비 수단이 아닙니다. 흰색은 지도 공원 초록 위에서
  // 1.34:1밖에 안 됩니다. 대비를 만드는 건 채움색이고, 테두리는 도로
  // 그림자나 건물처럼 어두운 지도 요소 위에서 핀을 떼어내는 역할입니다.
  const outlineWidth = selected ? 3.5 : 2.5;

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${PIN_VIEWBOX.width} ${PIN_VIEWBOX.height}">`,
    `<path d="${PIN_BODY_PATH}" fill="${color}" stroke="${OUTLINE_COLOR}" stroke-width="${outlineWidth}"/>`,
    `<g transform="${GLYPH_TRANSFORM}" fill="${GLYPH_COLOR}">`,
    `<path d="${glyphPath(iconKey)}"/>`,
    '</g>',
    '</svg>',
  ].join('');
}

function toDataUri(svg: string): string {
  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
}

function readColorToken(token: string | undefined): string {
  const name = token ?? 'category-default';

  const cached = colorCache.get(name);
  if (cached !== undefined) return cached;

  // 마커 수만큼 부르면 강제 리플로우가 나므로 한 번 읽고 기억합니다.
  const value = readCssVariable(name);
  const resolved = value || readCssVariable('category-default') || LAST_RESORT_COLOR;

  colorCache.set(name, resolved);
  return resolved;
}

function readCssVariable(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(`--${name}`).trim();
}
