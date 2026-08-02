import type { Place } from '../src/shared/place';

/**
 * 생성 파일을 쓰고 다시 읽습니다.
 *
 * 쓰기와 읽기를 한곳에 둡니다. 둘이 떨어져 있으면 형식이 어긋나도
 * 읽기가 조용히 빈 배열을 돌려주고, 시각이 매번 새로 찍히는데도
 * 아무 오류가 안 납니다. 실제로 그렇게 한 번 당했습니다.
 */

const MARKER = 'IMPORTED_PLACES: Place[] = ';

export function renderGeneratedPlaces(places: Place[]): string {
  return [
    '// 이 파일은 `npm run import:places`가 만듭니다. 직접 고치지 마세요.',
    '// 내용을 바꾸려면 data/places.csv를 고치고 다시 가져오세요.',
    '',
    "import type { Place } from '../shared/place';",
    '',
    `export const ${MARKER}${JSON.stringify(places, null, 2)};`,
    '',
  ].join('\n');
}

/** 읽지 못하면 빈 배열입니다. 이전 기록이 없을 뿐 오류는 아닙니다. */
export function parseGeneratedPlaces(text: string): Place[] {
  const start = text.indexOf(MARKER);
  if (start === -1) return [];

  const end = text.lastIndexOf(']');
  if (end === -1) return [];

  try {
    const parsed: unknown = JSON.parse(text.slice(start + MARKER.length, end + 1));
    return Array.isArray(parsed) ? (parsed as Place[]) : [];
  } catch {
    return [];
  }
}
