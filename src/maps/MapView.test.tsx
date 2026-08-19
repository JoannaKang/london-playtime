import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { GoogleMapsLoadError } from './googleMapsLoader';
import { SERVICE_CENTER } from '../shared/serviceArea';
import { DEFAULT_ZOOM, LONDON_CENTER, MIN_ZOOM, MapView } from './MapView';

const mapConstructor = vi.fn();

beforeEach(() => {
  mapConstructor.mockClear();
  vi.stubGlobal('google', { maps: { Map: mapConstructor } });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const neverResolves = () => new Promise<void>(() => {});
const succeeds = () => Promise.resolve();
const failsWith = (reason: 'missing-key' | 'load-failed') => () =>
  Promise.reject(new GoogleMapsLoadError(reason, '내부 오류 원문'));

describe('MapView', () => {
  it('불러오는 동안 진행 중임을 알린다', () => {
    render(<MapView loadScript={neverResolves} />);

    expect(screen.getByText('지도를 불러오는 중')).toBeInTheDocument();
  });

  it('준비되면 지도를 그리고 로딩 문구를 지운다', async () => {
    render(<MapView loadScript={succeeds} />);

    await waitFor(() => expect(mapConstructor).toHaveBeenCalledTimes(1));
    expect(screen.queryByText('지도를 불러오는 중')).not.toBeInTheDocument();
  });

  it('처음 열면 센트럴 런던이다', async () => {
    render(<MapView loadScript={succeeds} />);

    await waitFor(() => expect(mapConstructor).toHaveBeenCalled());
    // 등록 범위는 100km까지지만 처음 보이는 화면은 런던이어야 합니다.
    // 열자마자 남동부 전체가 보이면 핀 몇 개가 점처럼 흩어져 보일 뿐입니다.
    expect(mapConstructor.mock.calls[0][1]).toMatchObject({
      center: SERVICE_CENTER,
      zoom: DEFAULT_ZOOM,
    });
    expect(LONDON_CENTER).toEqual(SERVICE_CENTER);
  });

  it('한 손가락으로 지도를 밀 수 있다', async () => {
    render(<MapView loadScript={succeeds} />);

    await waitFor(() => expect(mapConstructor).toHaveBeenCalled());
    // 기본값은 지도가 스크롤되는 상자 안에 있으면 두 손가락을 요구합니다.
    // 등록 폼의 지도가 그 경우인데, 유모차를 한 손으로 잡은 사람에게
    // 두 손가락은 막힌 길입니다.
    expect(mapConstructor.mock.calls[0][1]).toMatchObject({ gestureHandling: 'greedy' });
  });

  it('근교까지는 줌아웃되지만 그 밖으로는 나가지 않는다', async () => {
    render(<MapView loadScript={succeeds} />);

    await waitFor(() => expect(mapConstructor).toHaveBeenCalled());
    // 제한이 없으면 손가락 한 번에 세계 지도로 튀어나갑니다.
    expect(mapConstructor.mock.calls[0][1]).toMatchObject({ minZoom: MIN_ZOOM });
    expect(MIN_ZOOM).toBeLessThan(DEFAULT_ZOOM);
  });

  it('넘겨받은 위치와 줌으로 지도를 만든다', async () => {
    render(<MapView loadScript={succeeds} center={{ lat: 51.5, lng: -0.1 }} zoom={15} />);

    await waitFor(() => expect(mapConstructor).toHaveBeenCalled());
    expect(mapConstructor.mock.calls[0][1]).toMatchObject({ center: { lat: 51.5, lng: -0.1 }, zoom: 15 });
  });

  it('실패하면 안내와 다시 시도 버튼을 보여준다', async () => {
    render(<MapView loadScript={failsWith('load-failed')} />);

    expect(await screen.findByRole('alert')).toHaveTextContent('네트워크');
    expect(screen.getByRole('button', { name: '다시 시도' })).toBeInTheDocument();
  });

  it('실패 화면에 내부 오류 원문을 노출하지 않는다', async () => {
    render(<MapView loadScript={failsWith('missing-key')} />);

    const alert = await screen.findByRole('alert');
    expect(alert).not.toHaveTextContent('내부 오류 원문');
  });

  it('구글이 얹는 장소 아이콘을 지워 우리 핀이 묻히지 않게 한다', async () => {
    render(<MapView loadScript={succeeds} />);
    await waitFor(() => expect(mapConstructor).toHaveBeenCalled());

    const { styles } = mapConstructor.mock.calls[0][1];
    expect(styles).toContainEqual({
      featureType: 'poi',
      elementType: 'labels.icon',
      stylers: [{ visibility: 'off' }],
    });
  });

  it('지도 채도를 낮춰 우리가 얹은 것이 떠 보이게 한다', async () => {
    render(<MapView loadScript={succeeds} />);
    await waitFor(() => expect(mapConstructor).toHaveBeenCalled());

    // 지도와 UI가 같은 채도대에서 경쟁하면 둘 다 탁해집니다.
    const { styles } = mapConstructor.mock.calls[0][1];
    const geometry = styles.find(
      (style: google.maps.MapTypeStyle) =>
        style.elementType === 'geometry' && style.featureType === undefined,
    );
    expect(geometry.stylers).toContainEqual({ saturation: -35 });
  });

  it('키가 거부되면 접속 주소를 함께 보여준다', async () => {
    render(<MapView loadScript={succeeds} />);
    await waitFor(() => expect(mapConstructor).toHaveBeenCalled());

    act(() => window.gm_authFailure?.());

    // 폰에서는 콘솔을 볼 수 없어서, 어느 주소가 막혔는지 화면이 알려줘야
    // 지도 키에 무엇을 등록해야 할지 알 수 있습니다.
    expect(await screen.findByRole('alert')).toHaveTextContent(window.location.hostname);
  });

  it('지도가 준비되기 전에는 자식을 그리지 않는다', () => {
    // 핀은 지도 없이는 얹을 곳이 없습니다. 자식마다 방어 코드를 쓰는 대신
    // 아예 그리지 않아서 자식이 지도가 있다고 가정할 수 있게 합니다.
    render(
      <MapView loadScript={neverResolves}>
        <p>핀 자리</p>
      </MapView>,
    );

    expect(screen.queryByText('핀 자리')).not.toBeInTheDocument();
  });

  it('지도가 준비되면 자식을 그린다', async () => {
    render(
      <MapView loadScript={succeeds}>
        <p>핀 자리</p>
      </MapView>,
    );

    expect(await screen.findByText('핀 자리')).toBeInTheDocument();
  });

  it('다시 렌더돼도 지도를 다시 만들지 않는다', async () => {
    const { rerender } = render(<MapView loadScript={succeeds} />);
    await waitFor(() => expect(mapConstructor).toHaveBeenCalledTimes(1));

    rerender(<MapView loadScript={succeeds} />);

    expect(mapConstructor).toHaveBeenCalledTimes(1);
  });

  it('다시 시도를 누르면 지도를 다시 불러온다', async () => {
    let shouldFail = true;
    const loadScript = vi.fn(() =>
      shouldFail ? Promise.reject(new GoogleMapsLoadError('load-failed', '실패')) : Promise.resolve(),
    );
    render(<MapView loadScript={loadScript} />);
    await screen.findByRole('alert');

    shouldFail = false;
    await userEvent.click(screen.getByRole('button', { name: '다시 시도' }));

    await waitFor(() => expect(mapConstructor).toHaveBeenCalledTimes(1));
    expect(loadScript).toHaveBeenCalledTimes(2);
  });
});

describe('보여줄 것이 준비됐다고 알리기', () => {
  let listeners: Record<string, () => void> = {};

  beforeEach(() => {
    listeners = {};
    mapConstructor.mockImplementation(() => ({
      addListener: (event: string, handler: () => void) => {
        listeners[event] = handler;
        return {
          remove: () => {
            delete listeners[event];
          },
        };
      },
    }));
  });

  // 기본 구현으로 되돌립니다. 안 그러면 다음 파일의 테스트까지 이 대역을 씁니다.
  afterEach(() => mapConstructor.mockReset());

  it('지도 객체가 생긴 것만으로는 안 알린다', async () => {
    const settled = vi.fn();
    render(<MapView loadScript={succeeds} onSettled={settled} />);

    await waitFor(() => expect(mapConstructor).toHaveBeenCalled());

    /*
     * new google.maps.Map()은 바로 돌아오고 타일은 그 뒤에 채워집니다.
     * 여기서 알리면 회색판이 그대로 드러납니다.
     */
    expect(settled).not.toHaveBeenCalled();
  });

  it('타일이 그려지면 알린다', async () => {
    const settled = vi.fn();
    render(<MapView loadScript={succeeds} onSettled={settled} />);
    await waitFor(() => expect(listeners.tilesloaded).toBeTypeOf('function'));

    act(() => listeners.tilesloaded());

    expect(settled).toHaveBeenCalled();
  });

  it('지도를 못 불러왔을 때도 알린다', async () => {
    const settled = vi.fn();

    render(<MapView loadScript={failsWith('load-failed')} onSettled={settled} />);

    // 오류 화면도 보여줘야 하는 화면입니다. 안 알리면 실패한 사람은
    // 가림막만 보다 8초를 채웁니다.
    await waitFor(() => expect(settled).toHaveBeenCalled());
  });

  it('안 넘겨도 지도는 그대로 뜬다', async () => {
    // 등록 폼과 정정 폼의 지도가 이 경우입니다.
    render(<MapView loadScript={succeeds} />);

    await waitFor(() => expect(mapConstructor).toHaveBeenCalled());
    expect(listeners.tilesloaded).toBeUndefined();
  });
});
