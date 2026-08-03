import { distanceFromCenterKm, isInsideServiceArea, SERVICE_CENTER } from './serviceArea';

/**
 * 근사 좌표입니다. 몇 km 오차는 있을 수 있으나 100km 경계에서 멀리 떨어져 있어
 * 안/밖 판정이 뒤집히지 않습니다. 경계에 아슬아슬한 곳은 일부러 쓰지 않았습니다.
 */
const YOUNG_VA = { lat: 51.5296, lng: -0.0553 };
const LEGOLAND_WINDSOR = { lat: 51.462, lng: -0.633 };
const WOBURN_FOREST = { lat: 52.018, lng: -0.532 };
const BRIGHTON = { lat: 50.82, lng: -0.137 };
const OXFORD = { lat: 51.752, lng: -1.258 };

describe('distanceFromCenterKm', () => {
  it('중심에서는 0이다', () => {
    expect(distanceFromCenterKm(SERVICE_CENTER)).toBeCloseTo(0, 5);
  });

  it('알려진 거리를 대략 맞춘다', () => {
    // 브라이턴은 런던에서 남쪽으로 대략 75~80km입니다.
    expect(distanceFromCenterKm(BRIGHTON)).toBeGreaterThan(70);
    expect(distanceFromCenterKm(BRIGHTON)).toBeLessThan(85);
  });
});

describe('isInsideServiceArea', () => {
  it('런던 안의 장소를 통과시킨다', () => {
    expect(isInsideServiceArea(YOUNG_VA)).toBe(true);
  });

  it('당일치기로 갈 만한 근교를 통과시킨다', () => {
    // 상자로 자를 때는 이 셋이 전부 막혔습니다. 런던에서 멀어서가 아니라
    // 상자 모양이 행정구역이라서였습니다.
    expect(isInsideServiceArea(LEGOLAND_WINDSOR)).toBe(true);
    expect(isInsideServiceArea(WOBURN_FOREST)).toBe(true);
    expect(isInsideServiceArea(OXFORD)).toBe(true);
  });

  it('하루에 다녀올 수 없는 곳을 막는다', () => {
    expect(isInsideServiceArea({ lat: 48.858, lng: 2.295 })).toBe(false); // 파리
    expect(isInsideServiceArea({ lat: 55.953, lng: -3.188 })).toBe(false); // 에든버러
    expect(isInsideServiceArea({ lat: 37.5665, lng: 126.978 })).toBe(false); // 서울
  });

  it('위도와 경도를 바꿔 넣은 좌표를 잡는다', () => {
    // 51도가 경도 자리에 오면 카자흐스탄쯤입니다.
    expect(isInsideServiceArea({ lat: YOUNG_VA.lng, lng: YOUNG_VA.lat })).toBe(false);
  });

  it('경도 부호를 빠뜨린 좌표는 잡지 못한다', () => {
    // 이건 실패가 아니라 한계입니다. 잊고 이 검사를 믿지 않도록 적어둡니다.
    //
    // 우리 범위는 본초자오선 위에 얹혀 있습니다. 그래서 경도 부호를 뒤집어도
    // 점이 자오선 건너편으로 조금 옮겨갈 뿐 원 밖으로 나가지 않습니다.
    // Young V&A는 6km에서 13km로, 옥스퍼드는 83km에서 99km로 갈 뿐입니다.
    expect(isInsideServiceArea({ lat: YOUNG_VA.lat, lng: -YOUNG_VA.lng })).toBe(true);
    expect(isInsideServiceArea({ lat: OXFORD.lat, lng: -OXFORD.lng })).toBe(true);

    // 좌표를 눈으로 확인하는 일은 결국 사람이 해야 합니다.
    // 이 검사가 대신해 주는 것은 아래처럼 대륙 단위로 튄 경우까지입니다.
  });

  it('숫자가 아니면 밖으로 본다', () => {
    expect(isInsideServiceArea({ lat: Number.NaN, lng: -0.1 })).toBe(false);
    expect(isInsideServiceArea({ lat: 51.5, lng: Number.POSITIVE_INFINITY })).toBe(false);
  });
});
