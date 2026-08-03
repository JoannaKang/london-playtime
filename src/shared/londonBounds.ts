import type { Coordinates } from './place';

/**
 * 런던 대략 경계.
 *
 * 이 검사는 정확한 행정 경계를 재려는 것이 아닙니다. 좌표 부호를 빠뜨리거나
 * 위도와 경도를 바꿔 넣는 실수를 잡는 것이 목적입니다. 그런 실수는 핀을
 * 대서양이나 적도에 찍어놓고도 아무 말이 없어서, 지도를 열기 전까지 모릅니다.
 *
 * 넉넉하게 잡았습니다. 경계를 조이면 런던 가장자리의 진짜 장소가 막힙니다.
 * 그 대가는 실수를 놓치는 것보다 큽니다.
 *
 * 서비스가 런던 밖으로 넓어지면 이 상수 하나만 고치면 됩니다.
 */
export const LONDON_BOUNDS = {
  minLat: 51.28,
  maxLat: 51.7,
  minLng: -0.52,
  maxLng: 0.34,
} as const;

/** 좌표가 런던 범위 안인지 봅니다. 숫자가 아니면 밖으로 봅니다. */
export function isInsideLondon({ lat, lng }: Coordinates): boolean {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return false;

  return (
    lat >= LONDON_BOUNDS.minLat &&
    lat <= LONDON_BOUNDS.maxLat &&
    lng >= LONDON_BOUNDS.minLng &&
    lng <= LONDON_BOUNDS.maxLng
  );
}
