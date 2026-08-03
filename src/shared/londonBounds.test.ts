import { isInsideLondon } from './londonBounds';

/** 실제로 지도에 찍혀 있는 장소들입니다. */
const YOUNG_VA = { lat: 51.5296, lng: -0.0553 };
const KEW_GARDENS = { lat: 51.4787, lng: -0.2956 };
const HEATHROW = { lat: 51.47, lng: -0.4543 };

describe('isInsideLondon', () => {
  it('런던 장소를 통과시킨다', () => {
    expect(isInsideLondon(YOUNG_VA)).toBe(true);
    // 서쪽 끝에 가까운 곳도 막히면 안 됩니다.
    expect(isInsideLondon(KEW_GARDENS)).toBe(true);
    expect(isInsideLondon(HEATHROW)).toBe(true);
  });

  it('서쪽 장소의 경도 부호를 빠뜨리면 잡는다', () => {
    // -0.4543을 0.4543으로 적으면 런던 동쪽 끝(0.34)을 넘어갑니다.
    expect(isInsideLondon({ lat: HEATHROW.lat, lng: -HEATHROW.lng })).toBe(false);
  });

  it('센트럴 런던의 경도 부호는 이 검사로 잡히지 않는다', () => {
    // 런던은 본초자오선에 걸쳐 있어 동쪽으로 0.34까지 뻗습니다. 그래서
    // -0.0553을 0.0553으로 적어도 범위 안입니다. 이 검사가 막아주는 것은
    // 좌표가 대륙 단위로 튄 경우까지고, 그 안쪽은 사람이 지도로 확인해야 합니다.
    // 실패가 아니라 한계입니다. 나중에 이 성질을 잊고 믿지 않도록 적어둡니다.
    expect(isInsideLondon({ lat: YOUNG_VA.lat, lng: -YOUNG_VA.lng })).toBe(true);
  });

  it('위도와 경도를 바꿔 넣은 좌표를 잡는다', () => {
    // 51도가 경도 자리에 오면 카자흐스탄쯤입니다.
    expect(isInsideLondon({ lat: YOUNG_VA.lng, lng: YOUNG_VA.lat })).toBe(false);
  });

  it('다른 도시를 막는다', () => {
    expect(isInsideLondon({ lat: 48.8584, lng: 2.2945 })).toBe(false); // 파리
    expect(isInsideLondon({ lat: 37.5665, lng: 126.978 })).toBe(false); // 서울
  });

  it('숫자가 아니면 밖으로 본다', () => {
    // NaN은 어떤 비교에도 false라, 부등호만으로는 조용히 통과하는 값이 생깁니다.
    expect(isInsideLondon({ lat: Number.NaN, lng: -0.1 })).toBe(false);
    expect(isInsideLondon({ lat: 51.5, lng: Number.POSITIVE_INFINITY })).toBe(false);
  });

  it('경계 위의 값은 안으로 본다', () => {
    expect(isInsideLondon({ lat: 51.28, lng: -0.52 })).toBe(true);
    expect(isInsideLondon({ lat: 51.7, lng: 0.34 })).toBe(true);
    expect(isInsideLondon({ lat: 51.71, lng: 0 })).toBe(false);
  });
});
