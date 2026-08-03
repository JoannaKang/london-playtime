import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { IMPORTED_PLACES } from './data/places.generated';
import App from './App';

const neverResolves = () => new Promise<void>(() => {});

/** 핀 클릭 처리기를 붙잡아 두었다가 테스트에서 눌러봅니다. */
let markerClicks: Array<() => void> = [];

const markerConstructor = vi.fn(() => ({
  addListener: (event: string, handler: () => void) => {
    if (event === 'click') markerClicks.push(handler);
    return { remove: () => {} };
  },
  setMap: vi.fn(),
  setIcon: vi.fn(),
  setZIndex: vi.fn(),
}));

class FakePoint {
  constructor(
    readonly x: number,
    readonly y: number,
  ) {}
}

class FakeSize {
  constructor(
    readonly width: number,
    readonly height: number,
  ) {}
}

beforeEach(() => {
  markerClicks = [];
  markerConstructor.mockClear();
  vi.stubGlobal('google', {
    maps: {
      Map: vi.fn(() => ({
        panTo: vi.fn(),
        panBy: vi.fn(),
        getDiv: () => ({ offsetHeight: 800 }),
        // 위치를 고르는 핀이 이 둘을 씁니다. 없으면 등록 화면이 통째로 죽습니다.
        addListener: () => ({ remove: () => {} }),
        getCenter: () => ({ lat: () => 51.5074, lng: () => -0.1278 }),
        setZoom: () => {},
      })),
      Marker: markerConstructor,
      Point: FakePoint,
      Size: FakeSize,
    },
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('App', () => {
  it('서비스 이름을 제목으로 보여준다', () => {
    render(<App loadScript={neverResolves} />);

    expect(screen.getByRole('heading', { name: 'London Playtime' })).toBeInTheDocument();
  });

  it('첫 화면에 지도를 띄운다', () => {
    render(<App loadScript={neverResolves} />);

    expect(screen.getByRole('region', { name: '장소 지도' })).toBeInTheDocument();
  });

  it('지도가 준비되면 장소를 핀으로 찍는다', async () => {
    render(<App loadScript={() => Promise.resolve()} />);

    await waitFor(() => expect(markerConstructor).toHaveBeenCalledTimes(IMPORTED_PLACES.length));
  });

  it('카테고리 필터를 보여준다', async () => {
    render(<App loadScript={neverResolves} />);

    expect(await screen.findByRole('button', { name: '카페' })).toBeInTheDocument();
  });

  it('카테고리를 고르면 그 카테고리 장소만 지도에 남는다', async () => {
    render(<App loadScript={() => Promise.resolve()} />);
    await waitFor(() => expect(markerConstructor).toHaveBeenCalledTimes(IMPORTED_PLACES.length));
    markerConstructor.mockClear();

    await userEvent.click(await screen.findByRole('button', { name: '카페' }));

    const cafeCount = IMPORTED_PLACES.filter((place) => place.categorySlug === 'cafe').length;
    await waitFor(() => expect(markerConstructor).toHaveBeenCalledTimes(cafeCount));
  });

  it('핀을 누르면 그 장소의 상세를 보여준다', async () => {
    render(<App loadScript={() => Promise.resolve()} />);
    await waitFor(() => expect(markerClicks).toHaveLength(IMPORTED_PLACES.length));

    act(() => markerClicks[0]());

    expect(await screen.findByRole('dialog', { name: IMPORTED_PLACES[0].name })).toBeInTheDocument();
  });

  it('장소를 등록할 수 있다고 알려준다', async () => {
    render(<App loadScript={neverResolves} />);

    // 여러 사람이 정보를 보태는 것이 이 서비스의 전부입니다.
    // 보탤 수 있다는 사실을 모르면 아무 일도 일어나지 않습니다.
    expect(await screen.findByRole('button', { name: '장소 등록' })).toBeInTheDocument();
  });

  it('등록 버튼을 누르면 아는 것부터 묻는다', async () => {
    render(<App loadScript={() => Promise.resolve()} />);

    await userEvent.click(await screen.findByRole('button', { name: '장소 등록' }));

    // 위치를 먼저 물으면 집에서 넣는 사람은 우편번호를 몰라 막힙니다.
    expect(await screen.findByRole('dialog', { name: '장소 등록' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: '어떤 곳이에요?' })).toBeInTheDocument();
  });

  it('등록하는 동안에는 필터 칩과 등록 버튼을 감춘다', async () => {
    render(<App loadScript={() => Promise.resolve()} />);
    await userEvent.click(await screen.findByRole('button', { name: '장소 등록' }));

    // 지도 위에 뜨는 것끼리 엄지가 닿는 자리를 두고 경쟁하면 잘못 누릅니다.
    expect(screen.queryByRole('button', { name: '카페' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '장소 등록' })).not.toBeInTheDocument();
  });

  it('그만두면 지도로 돌아온다', async () => {
    render(<App loadScript={() => Promise.resolve()} />);
    await userEvent.click(await screen.findByRole('button', { name: '장소 등록' }));

    await userEvent.click(screen.getByRole('button', { name: '그만두기' }));

    expect(await screen.findByRole('button', { name: '카페' })).toBeInTheDocument();
  });

  it('상세를 여는 동안에는 필터 칩을 감춘다', async () => {
    render(<App loadScript={() => Promise.resolve()} />);
    await waitFor(() => expect(markerClicks.length).toBeGreaterThan(0));

    act(() => markerClicks[0]());

    // 시트와 칩이 겹치면 화면 아래쪽이 어지러워집니다.
    expect(screen.queryByRole('button', { name: '카페' })).not.toBeInTheDocument();
  });

  it('상세를 닫으면 필터 칩이 돌아온다', async () => {
    render(<App loadScript={() => Promise.resolve()} />);
    await waitFor(() => expect(markerClicks.length).toBeGreaterThan(0));
    act(() => markerClicks[0]());

    await userEvent.click(await screen.findByRole('button', { name: '닫기' }));

    expect(await screen.findByRole('button', { name: '카페' })).toBeInTheDocument();
  });

  it('지도를 가리는 온보딩 없이 바로 지도를 보여준다', () => {
    render(<App loadScript={neverResolves} />);

    // 첫 화면의 유일한 목적은 "지금 여기 근처"를 보는 것입니다.
    // 시작하기 같은 관문을 두면 3초 안에 답을 얻을 수 없습니다.
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /시작/ })).not.toBeInTheDocument();
  });
});
