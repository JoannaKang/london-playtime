import type { Coordinates } from './place';

/**
 * 장소를 등록할 수 있는 범위.
 *
 * 이 검사는 두 가지 일을 합니다.
 *
 *   1. 대륙 단위로 튄 좌표를 잡습니다. 위도와 경도를 바꿔 넣으면 핀이
 *      카자흐스탄에 찍히는데, 지도를 열기 전까지 아무도 모릅니다.
 *   2. 이 지도가 다루는 지역이 어디까지인지 한 곳에 적어둡니다.
 *
 * 잡지 못하는 것도 분명히 해둡니다. **경도 부호 오타는 걸리지 않습니다.**
 * 우리 범위가 본초자오선 위에 얹혀 있어서, 부호를 뒤집어도 점이 자오선
 * 건너편으로 조금 옮겨갈 뿐 원 밖으로 나가지 않기 때문입니다. 옥스퍼드조차
 * 83km에서 99km로 갈 뿐입니다. 좌표가 맞는지는 결국 사람이 지도로 봐야 합니다.
 *
 * 서비스 범위를 실제로 정하는 것은 이 검사가 아니라 관리자 승인입니다.
 * 그래서 넉넉하게 잡습니다. 너무 좁아서 진짜 장소를 막는 쪽이,
 * 넓어서 관리자가 한 번 거절하는 쪽보다 손해가 큽니다.
 *
 * 상자가 아니라 반경인 이유: 아이를 데리고 갈 수 있는지는 방향이 아니라
 * 거리의 문제입니다. 행정구역 모양 상자를 쓰면 29km인 Thorpe Park는
 * 통과하는데 31km인 St Albans가 막히는 일이 생깁니다.
 */

/** 트라팔가 광장 근처. 런던에서 거리를 잴 때 쓰는 관습적인 기준점입니다. */
export const SERVICE_CENTER: Coordinates = { lat: 51.5074, lng: -0.1278 };

/**
 * 아이를 데리고 하루에 다녀올 수 있는 거리입니다. 기차나 차로 1~2시간.
 * Woburn Forest(63km), Brighton(77km), Oxford(83km)가 들어옵니다.
 */
export const SERVICE_RADIUS_KM = 100;

const EARTH_RADIUS_KM = 6371;
const toRadians = (degrees: number) => (degrees * Math.PI) / 180;

/** 런던 중심에서 몇 km인지 잽니다. 좌표가 숫자가 아니면 NaN을 돌려줍니다. */
export function distanceFromCenterKm({ lat, lng }: Coordinates): number {
  const dLat = toRadians(lat - SERVICE_CENTER.lat);
  const dLng = toRadians(lng - SERVICE_CENTER.lng);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRadians(SERVICE_CENTER.lat)) * Math.cos(toRadians(lat)) * Math.sin(dLng / 2) ** 2;

  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(a));
}

/** 등록할 수 있는 범위 안인지 봅니다. 숫자가 아니면 밖으로 봅니다. */
export function isInsideServiceArea(location: Coordinates): boolean {
  const distance = distanceFromCenterKm(location);

  // NaN은 어떤 부등호 비교에도 false라 우연히 걸러지지만, 우연에 기대지 않습니다.
  return Number.isFinite(distance) && distance <= SERVICE_RADIUS_KM;
}
