import { distanceKm } from '../shared/distance';
import type { Coordinates, Place } from '../shared/place';

/**
 * 고른 자리 근처에 이미 등록된 장소를 찾습니다.
 *
 * 익명 제출에서 가장 흔한 나쁜 제출은 악의가 아니라 중복입니다. 같은 카페를
 * 세 사람이 올리고, 사장님이 세 번 거절합니다. 좌표가 정해지는 순간 근처에
 * 뭐가 있는지 보여주면 대부분 그 자리에서 멈춥니다.
 *
 * 막지는 않습니다. 한 건물에 카페와 베이비 클래스가 같이 있을 수 있고,
 * 옆 가게는 다른 장소입니다. 판단은 제출하는 사람이 합니다.
 *
 * 이 함수는 이미 화면에 있는 승인된 장소 목록만 봅니다. 서버에 묻지 않으므로
 * 요청도 과금도 없고, 지도가 들고 있던 자료를 한 번 더 쓸 뿐입니다.
 */

/** 걸어서 2분 거리입니다. 같은 건물과 바로 옆 가게가 들어옵니다. */
export const NEARBY_RADIUS_KM = 0.15;
/** 넘게 보여주면 목록을 훑느라 정작 제출이 늦어집니다. */
const MAX_RESULTS = 3;

export interface NearbyPlace {
  place: Place;
  distanceKm: number;
}

export function nearbyPlaces(
  places: Place[],
  location: Coordinates | null,
  radiusKm: number = NEARBY_RADIUS_KM,
): NearbyPlace[] {
  if (!location) return [];

  return places
    .map((place) => ({ place, distanceKm: distanceKm(location, place.location) }))
    // NaN은 어떤 부등호에도 false라 저절로 빠지지만, 우연에 기대지 않습니다.
    .filter((candidate) => Number.isFinite(candidate.distanceKm))
    .filter((candidate) => candidate.distanceKm <= radiusKm)
    // 가장 가까운 것이 가장 헷갈리는 것입니다.
    .sort((a, b) => a.distanceKm - b.distanceKm)
    .slice(0, MAX_RESULTS);
}
