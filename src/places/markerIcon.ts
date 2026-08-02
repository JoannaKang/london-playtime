import type { Category } from '../shared/taxonomy';
import { pinPath } from './pinShapes';

/**
 * 카테고리 정의를 지도 마커 모양으로 바꿉니다.
 *
 * 매핑 키가 카테고리 slug가 아니라 iconKey·colorToken입니다. 그래서 운영 중
 * `slug: 'bakery', iconKey: 'cup', colorToken: 'category-cafe'` 같은 카테고리를
 * DB에 넣으면 배포 없이 곧바로 카페와 같은 핀으로 그려집니다.
 */

const BASE_SCALE = 1;
/** 선택된 핀. 면적으로 1.69배라 눈에 띄면서 다른 핀을 밀어내지 않습니다. */
const SELECTED_SCALE = 1.3;

const STROKE_COLOR = '#fffcf7';

/**
 * CSS가 아직 안 붙은 환경(테스트 등)을 위한 최후의 값입니다.
 * 색의 진실의 출처는 index.css의 --category-* 토큰이지, 이 상수가 아닙니다.
 */
const LAST_RESORT_COLOR = '#566270';

// 마커 수만큼 getComputedStyle을 부르면 강제 리플로우가 납니다.
const colorCache = new Map<string, string>();

export function markerIcon(category: Category | undefined, selected: boolean): google.maps.Symbol {
  return {
    path: pinPath(category?.iconKey),
    fillColor: readColorToken(category?.colorToken),
    fillOpacity: 1,
    // 흰 테두리는 대비 수단이 아닙니다. 흰색은 지도 공원 초록 위에서
    // 1.34:1밖에 안 됩니다. 대비를 만드는 건 채움색이고, 테두리는 도로
    // 그림자나 건물처럼 어두운 지도 요소 위에서 핀을 떼어내는 역할입니다.
    strokeColor: STROKE_COLOR,
    strokeWeight: selected ? 4 : 3,
    scale: selected ? SELECTED_SCALE : BASE_SCALE,
    // 이 값이 0,0이어야 배율을 바꿔도 핀 끝이 좌표에서 움직이지 않습니다.
    // 0이 아닌 값을 넣으면 확대할 때 핀이 도로 건너편으로 튄 것처럼 보입니다.
    anchor: new google.maps.Point(0, 0),
  };
}

function readColorToken(token: string | undefined): string {
  const name = token ?? 'category-default';

  const cached = colorCache.get(name);
  if (cached !== undefined) return cached;

  const value = getComputedStyle(document.documentElement).getPropertyValue(`--${name}`).trim();
  // 정의되지 않은 colorToken이면 기본 카테고리 색으로 떨어집니다.
  const resolved = value || fallbackColor();

  colorCache.set(name, resolved);
  return resolved;
}

function fallbackColor(): string {
  const value = getComputedStyle(document.documentElement)
    .getPropertyValue('--category-default')
    .trim();

  return value || LAST_RESORT_COLOR;
}
