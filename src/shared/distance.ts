import type { Coordinates } from './place';

/**
 * 두 좌표 사이의 거리(km).
 *
 * 하버사인입니다. 평면으로 근사하면 위도에 따라 오차가 생기는데, 이 값은
 * "이미 등록된 장소인가"를 판단하는 데 쓰여서 수십 미터가 결과를 바꿉니다.
 * 다섯 줄 더 쓰고 정확한 쪽이 낫습니다.
 */

const EARTH_RADIUS_KM = 6371;
const toRadians = (degrees: number) => (degrees * Math.PI) / 180;

/** 좌표가 숫자가 아니면 NaN입니다. 비교하는 쪽에서 걸러야 합니다. */
export function distanceKm(a: Coordinates, b: Coordinates): number {
  const dLat = toRadians(b.lat - a.lat);
  const dLng = toRadians(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRadians(a.lat)) * Math.cos(toRadians(b.lat)) * Math.sin(dLng / 2) ** 2;

  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(h));
}
