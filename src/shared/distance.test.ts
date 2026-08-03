import { distanceKm } from './distance';

const YOUNG_VA = { lat: 51.5296, lng: -0.0553 };
const TRAFALGAR = { lat: 51.5074, lng: -0.1278 };

describe('distanceKm', () => {
  it('같은 곳이면 0이다', () => {
    expect(distanceKm(YOUNG_VA, YOUNG_VA)).toBeCloseTo(0, 6);
  });

  it('알려진 거리를 대략 맞춘다', () => {
    // 트라팔가 광장에서 Young V&A까지는 직선으로 5~6km입니다.
    const km = distanceKm(TRAFALGAR, YOUNG_VA);
    expect(km).toBeGreaterThan(4.5);
    expect(km).toBeLessThan(6.5);
  });

  it('어느 쪽에서 재도 같다', () => {
    expect(distanceKm(TRAFALGAR, YOUNG_VA)).toBeCloseTo(distanceKm(YOUNG_VA, TRAFALGAR), 9);
  });

  it('가까운 거리를 미터 단위로 구분한다', () => {
    // 이 함수는 "이미 등록된 장소인가"를 판단하는 데 쓰입니다.
    // 수십 미터가 결과를 바꾸므로 평면 근사로는 부족합니다.
    const hundredMetresNorth = { lat: YOUNG_VA.lat + 0.0009, lng: YOUNG_VA.lng };
    const km = distanceKm(YOUNG_VA, hundredMetresNorth);

    expect(km).toBeGreaterThan(0.09);
    expect(km).toBeLessThan(0.11);
  });

  it('숫자가 아니면 NaN을 돌려준다', () => {
    // 조용히 0을 돌려주면 "같은 자리"로 읽혀서 멀쩡한 제출이 중복으로 걸립니다.
    expect(distanceKm(YOUNG_VA, { lat: Number.NaN, lng: 0 })).toBeNaN();
  });
});
