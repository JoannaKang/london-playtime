import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { IMPORTED_PLACES } from './data/places.generated';
import App from './App';

const neverResolves = () => new Promise<void>(() => {});

const markerConstructor = vi.fn(() => ({ addListener: vi.fn(), setMap: vi.fn() }));

beforeEach(() => {
  markerConstructor.mockClear();
  vi.stubGlobal('google', { maps: { Map: vi.fn(), Marker: markerConstructor } });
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

  it('지도를 가리는 온보딩 없이 바로 지도를 보여준다', () => {
    render(<App loadScript={neverResolves} />);

    // 첫 화면의 유일한 목적은 "지금 여기 근처"를 보는 것입니다.
    // 시작하기 같은 관문을 두면 3초 안에 답을 얻을 수 없습니다.
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /시작/ })).not.toBeInTheDocument();
  });
});
