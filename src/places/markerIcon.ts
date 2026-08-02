import type { Category } from '../shared/taxonomy';
import { glyphPath } from './categoryGlyphs';
import { GLYPH_TRANSFORM, PIN_BODY_PATH, PIN_CONTACT, PIN_TIP, PIN_VIEWBOX } from './pinShapes';

/**
 * 카테고리 정의를 지도 마커 그림으로 바꿉니다.
 *
 * 매핑 키가 카테고리 slug가 아니라 iconKey·colorToken입니다. 그래서 운영 중
 * `slug: 'bakery', iconKey: 'cup', colorToken: 'category-cafe'` 같은 카테고리를
 * DB에 넣으면 배포 없이 곧바로 카페와 같은 핀으로 그려집니다.
 */

/** 세로 52px일 때 가로가 44px입니다. 터치 대상 최소 44px을 여기서 확보합니다. */
const BASE_HEIGHT = 52;
const SELECTED_HEIGHT = 65;

const OUTLINE_COLOR = '#ffffff';
const SHADOW_RGB = '42,31,48';

interface CategoryColors {
  tint: string;
  tintHi: string;
  ink: string;
}

/**
 * CSS가 아직 안 붙은 환경(테스트 등)을 위한 최후의 값입니다.
 * 색의 진실의 출처는 index.css의 --category-* 토큰이지 이 상수가 아닙니다.
 */
const LAST_RESORT: CategoryColors = { tint: '#e9ebf0', tintHi: '#f4f5f8', ink: '#3a4353' };

const colorCache = new Map<string, CategoryColors>();
const iconCache = new Map<string, google.maps.Icon>();

export function markerIcon(category: Category | undefined, selected: boolean): google.maps.Icon {
  const iconKey = category?.iconKey ?? '';
  const colorToken = category?.colorToken ?? 'category-default';
  // 토큰 이름이 곧 색의 정체이므로 색값 대신 이름으로 기억합니다.
  const cacheKey = `${iconKey}|${colorToken}|${selected}`;

  const cached = iconCache.get(cacheKey);
  if (cached) return cached;

  const height = selected ? SELECTED_HEIGHT : BASE_HEIGHT;
  const width = (height * PIN_VIEWBOX.width) / PIN_VIEWBOX.height;

  const icon: google.maps.Icon = {
    url: toDataUri(buildSvg(iconKey, readColors(colorToken), selected)),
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

function buildSvg(iconKey: string, colors: CategoryColors, selected: boolean): string {
  // 선택되면 명암을 뒤집습니다. 새 색을 들이지 않고 가장 강한 변화를 얻습니다.
  const bodyFill = selected ? colors.ink : 'url(#body)';
  const glyphFill = selected ? colors.tint : colors.ink;
  const shadowOpacity = selected ? 0.42 : 0.34;
  const shadowOffset = selected ? 3 : 2;

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${PIN_VIEWBOX.width} ${PIN_VIEWBOX.height}">`,
    '<defs>',
    '<linearGradient id="body" x1="0" y1="0" x2="0" y2="1">',
    `<stop offset="0" stop-color="${colors.tintHi}"/>`,
    `<stop offset="0.62" stop-color="${colors.tint}"/>`,
    '</linearGradient>',
    '<filter id="drop" x="-40%" y="-40%" width="180%" height="180%">',
    `<feDropShadow dx="0" dy="${shadowOffset}" stdDeviation="2.2" flood-color="rgb(${SHADOW_RGB})" flood-opacity="${shadowOpacity}"/>`,
    '</filter>',
    '<filter id="contact" x="-60%" y="-200%" width="220%" height="500%">',
    '<feGaussianBlur stdDeviation="1.1"/>',
    '</filter>',
    '</defs>',
    // 발밑 그림자. 핀이 지도에 붙어 있지 않고 서 있게 보이는 건 이것 덕분입니다.
    `<ellipse cx="${PIN_CONTACT.cx}" cy="${PIN_CONTACT.cy}" rx="${PIN_CONTACT.rx}" ry="${PIN_CONTACT.ry}" fill="rgb(${SHADOW_RGB})" opacity="0.22" filter="url(#contact)"/>`,
    '<g filter="url(#drop)">',
    `<path d="${PIN_BODY_PATH}" fill="${bodyFill}" stroke="${OUTLINE_COLOR}" stroke-width="${selected ? 3.5 : 3}" stroke-linejoin="round"/>`,
    '</g>',
    // 지도 바탕과의 대비를 실제로 담당하는 층입니다. 흰 테두리는
    // 공원 초록 위에서 1.34:1밖에 안 되어 대비 역할을 하지 못합니다.
    selected
      ? ''
      : `<path d="${PIN_BODY_PATH}" fill="none" stroke="${colors.ink}" stroke-width="1.6" stroke-linejoin="round"/>`,
    `<g transform="${GLYPH_TRANSFORM}" fill="${glyphFill}">`,
    `<path d="${glyphPath(iconKey)}"/>`,
    '</g>',
    '</svg>',
  ].join('');
}

function toDataUri(svg: string): string {
  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
}

function readColors(token: string): CategoryColors {
  const cached = colorCache.get(token);
  if (cached) return cached;

  // 마커 수만큼 부르면 강제 리플로우가 나므로 한 번 읽고 기억합니다.
  const resolved: CategoryColors = {
    tint: readVariable(`${token}-tint`) || LAST_RESORT.tint,
    tintHi: readVariable(`${token}-tint-hi`) || LAST_RESORT.tintHi,
    ink: readVariable(`${token}-ink`) || LAST_RESORT.ink,
  };

  colorCache.set(token, resolved);
  return resolved;
}

function readVariable(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(`--${name}`).trim();
}
