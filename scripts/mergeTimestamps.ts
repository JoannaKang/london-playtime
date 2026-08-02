import type { Place } from '../src/shared/place';

/**
 * 이전에 가져온 결과의 시각을 물려받습니다.
 *
 * 가져올 때마다 모든 줄의 시각을 새로 찍으면, 한 곳만 고쳤는데도 diff가
 * 통째로 뒤집혀 무엇이 실제로 바뀌었는지 볼 수 없게 됩니다.
 * 내용이 그대로면 시각도 그대로 둡니다.
 */
export function mergeTimestamps(next: Place[], previous: Place[], now: string): Place[] {
  const before = new Map(previous.map((place) => [place.id, place]));

  return next.map((place) => {
    const old = before.get(place.id);
    if (!old) return place;

    return {
      ...place,
      // 처음 등록된 시점은 계속 유지합니다.
      createdAt: old.createdAt,
      updatedAt: hasSameContent(place, old) ? old.updatedAt : now,
    };
  });
}

function hasSameContent(a: Place, b: Place): boolean {
  return contentOf(a) === contentOf(b);
}

function contentOf(place: Place): string {
  const { createdAt, updatedAt, ...content } = place;
  void createdAt;
  void updatedAt;
  return JSON.stringify(content);
}
