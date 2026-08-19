import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { IMPORTED_PLACES } from './data/places.generated';
import type { PlaceEditDraft } from './shared/placeEdit';
import { shareText } from './places/sharePlace';
import { placeShareUrl } from './shared/placeUrl';
import App from './App';

const neverResolves = () => new Promise<void>(() => {});

/*
 * 진짜 App은 Supabase에서 승인된 장소를 읽습니다. 여기서는 고정된 목록을
 * 넣습니다 — 지도가 무엇을 어떻게 그리는지 보는 테스트라, 그 목록이 어디서
 * 왔는지는 물어볼 것이 아닙니다. 가져오는 쪽은 fetchApprovedPlaces가 봅니다.
 */
const fixture = () => Promise.resolve(IMPORTED_PLACES);

const renderApp = (loadScript: () => Promise<void> = neverResolves) =>
  render(<App loadScript={loadScript} fetchPlaces={fixture} />);

/** 지도가 준비된 상태에서 시작합니다. 핀을 보는 테스트가 씁니다. */
const renderWithMap = () => renderApp(() => Promise.resolve());

/** 핀 클릭 처리기를 붙잡아 두었다가 테스트에서 눌러봅니다. */
let markerClicks: Array<() => void> = [];

/** 「타일 다 그렸다」를 듣고 있는 쪽. 가림막이 이걸 보고 걷힙니다. */
let tilesLoaded: Array<() => void> = [];

/** 만들어진 핀들. 어느 것이 지도에서 떨어졌는지 보려고 들고 있습니다. */
let madeMarkers: Array<{ options: { title?: string }; setMap: ReturnType<typeof vi.fn> }> = [];

const markerConstructor = vi.fn((options: { title?: string }) => {
  const marker = {
    options,
    addListener: (event: string, handler: () => void) => {
      if (event === 'click') markerClicks.push(handler);
      return { remove: () => {} };
    },
    setMap: vi.fn(),
    setIcon: vi.fn(),
    setZIndex: vi.fn(),
    setPosition: vi.fn(),
    setTitle: vi.fn(),
  };
  madeMarkers.push(marker);
  return marker;
});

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
  madeMarkers = [];
  tilesLoaded = [];
  markerConstructor.mockClear();
  /*
   * 주소를 지도로 되돌립니다.
   *
   * 시트를 열면 주소가 `/place/<id>`로 바뀌고 jsdom은 그것을 파일 안에서
   * 계속 들고 있습니다. 안 되돌리면 다음 테스트가 시트가 열린 채로
   * 시작하는데, 실패가 그 테스트 자신과 아무 상관이 없어 보입니다.
   */
  window.history.replaceState(null, '', '/');
  vi.stubGlobal('google', {
    maps: {
      Map: vi.fn(() => ({
        panTo: vi.fn(),
        panBy: vi.fn(),
        getDiv: () => ({ offsetHeight: 800 }),
        // 위치를 고르는 핀이 이 둘을 씁니다. 없으면 등록 화면이 통째로 죽습니다.
        addListener: (event: string, handler: () => void) => {
          if (event === 'tilesloaded') tilesLoaded.push(handler);
          return { remove: () => {} };
        },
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
  vi.unstubAllEnvs();
});

describe('App', () => {
  it('서비스 이름을 제목으로 보여준다', () => {
    renderApp();

    expect(screen.getByRole('heading', { name: '런던 나들이' })).toBeInTheDocument();
  });

  it('첫 화면에 지도를 띄운다', () => {
    renderApp();

    expect(screen.getByRole('region', { name: '장소 지도' })).toBeInTheDocument();
  });

  it('지도가 준비되면 장소를 핀으로 찍는다', async () => {
    renderWithMap();

    await waitFor(() => expect(markerConstructor).toHaveBeenCalledTimes(IMPORTED_PLACES.length));
  });

  it('카테고리 필터를 보여준다', async () => {
    renderApp();

    expect(await screen.findByRole('button', { name: '카페' })).toBeInTheDocument();
  });

  it('카테고리를 고르면 그 카테고리 장소만 지도에 남는다', async () => {
    renderWithMap();
    await waitFor(() => expect(markerConstructor).toHaveBeenCalledTimes(IMPORTED_PLACES.length));
    markerConstructor.mockClear();

    await userEvent.click(await screen.findByRole('button', { name: '카페' }));

    const cafes = new Set(
      IMPORTED_PLACES.filter((place) => place.categorySlug === 'cafe').map((place) => place.name),
    );

    // 카페가 아닌 핀만 지도에서 떨어집니다.
    await waitFor(() =>
      expect(
        madeMarkers.filter((marker) => marker.setMap.mock.calls.length > 0).map((m) => m.options.title),
      ).toEqual(IMPORTED_PLACES.filter((p) => !cafes.has(p.name)).map((p) => p.name)),
    );

    /*
     * 그리고 아무것도 새로 만들지 않습니다. 예전에는 필터를 누를 때마다
     * 남는 핀까지 전부 다시 만들어서 지도가 눈에 띄게 깜빡였습니다.
     */
    expect(markerConstructor).not.toHaveBeenCalled();
  });

  /*
   * 빈 지도가 왜 비었는지 말해주는 자리입니다.
   *
   * 카테고리는 운영 중에 늘어나고, 새로 만든 분류는 반드시 장소 0개로
   * 시작합니다. 이 말이 없으면 그 칩은 "눌러도 아무 일 없는 칩"이 됩니다.
   */
  it('고른 카테고리에 장소가 없으면 왜 비었는지 알려준다', async () => {
    renderWithMap();

    await userEvent.click(await screen.findByRole('button', { name: '도서관' }));

    expect(await screen.findByText(/아직 등록된 곳이 없어요/)).toBeInTheDocument();
  });

  /*
   * 비어 있는 분류를 방금 본 사람입니다. "이 분류 말고 저런 분류였으면"
   * 이라는 말이 나오는 순간이 여기밖에 없어서 의견 폼을 이 자리에 겁니다.
   */
  it('비었다는 말 옆에 분류 의견을 받는 링크를 둔다', async () => {
    vi.stubEnv('VITE_FEEDBACK_FORM_URL', 'https://forms.gle/screenshot');
    renderWithMap();

    await userEvent.click(await screen.findByRole('button', { name: '도서관' }));

    const link = await screen.findByRole('link', { name: /이런 분류가 있으면 좋겠어요/ });
    expect(link).toHaveAttribute('href', 'https://forms.gle/screenshot');
  });

  it('폼 주소가 없으면 그 링크를 그리지 않는다', async () => {
    // 폼을 닫거나 아직 안 만들었을 때입니다. 눌러도 아무 데도 안 가는
    // 링크가 빈 화면 안내 밑에 붙어 있으면 안내까지 못 믿게 됩니다.
    renderWithMap();

    await userEvent.click(await screen.findByRole('button', { name: '도서관' }));

    await screen.findByText(/아직 등록된 곳이 없어요/);
    expect(screen.queryByRole('link', { name: /좋겠어요/ })).toBeNull();
  });

  /*
   * 라이브 리전은 내용보다 먼저 있어야 합니다. 같은 순간에 함께 붙으면
   * 낭독기가 지켜보기 시작하기 전에 이미 끝나 있어서 아무 말도 안 합니다.
   */
  it('비었다는 말을 담을 자리는 비어 있을 때도 화면에 있다', async () => {
    renderWithMap();

    await screen.findByRole('button', { name: '카페' });
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
  });

  it('고른 카테고리에 장소가 있으면 그 말을 하지 않는다', async () => {
    renderWithMap();

    await userEvent.click(await screen.findByRole('button', { name: '카페' }));

    await waitFor(() => expect(screen.getByRole('button', { name: '카페' })).toHaveAttribute('aria-pressed', 'true'));
    expect(screen.queryByText(/아직 등록된 곳이 없어요/)).not.toBeInTheDocument();
  });

  /*
   * 아직 불러오는 중에도 목록은 비어 있습니다. 그때 이 말을 띄우면
   * "없다"고 단정해놓고 곧 핀이 돋아납니다.
   */
  it('장소를 아직 불러오는 중이면 비었다고 말하지 않는다', async () => {
    render(<App loadScript={() => Promise.resolve()} fetchPlaces={() => new Promise(() => {})} />);

    await userEvent.click(await screen.findByRole('button', { name: '도서관' }));

    expect(screen.queryByText(/아직 등록된 곳이 없어요/)).not.toBeInTheDocument();
  });

  it('핀을 누르면 그 장소의 상세를 보여준다', async () => {
    renderWithMap();
    await waitFor(() => expect(markerClicks).toHaveLength(IMPORTED_PLACES.length));

    act(() => markerClicks[0]());

    // 시트는 dialog가 아닙니다. 뒤의 지도를 계속 보라고 만든 형태라
    // 모달이라고 알리면 거짓말이 됩니다.
    expect(
      await screen.findByRole('complementary', { name: IMPORTED_PLACES[0].name }),
    ).toBeInTheDocument();
  });

  it('닫아도 시트는 미끄러져 나갈 동안 화면에 남는다', async () => {
    renderWithMap();
    await waitFor(() => expect(markerClicks).toHaveLength(IMPORTED_PLACES.length));

    act(() => markerClicks[0]());
    await screen.findByRole('complementary', { name: IMPORTED_PLACES[0].name });

    await userEvent.click(screen.getByRole('button', { name: '닫기' }));

    // 아직 DOM에 있습니다. 없으면 미끄러져 나갈 것이 없습니다.
    expect(document.querySelector('.place-sheet--closing')).not.toBeNull();
    /*
     * 다만 낭독에서는 이미 빠졌습니다. 사용자가 닫은 것을 계속 읽으면
     * 닫기를 누른 뒤에도 방금 닫은 시트 안을 훑게 됩니다.
     */
    expect(screen.queryByRole('complementary', { name: IMPORTED_PLACES[0].name })).toBeNull();

    // 다 나가면 그 자리에 등록 버튼이 돌아옵니다.
    expect(await screen.findByRole('button', { name: '장소 등록' })).toBeInTheDocument();
    expect(document.querySelector('.place-sheet')).toBeNull();
  });

  it('핀에서 후기 쓰기까지 이어진다', async () => {
    const submitReview = vi.fn(async () => ({ ok: true as const }));
    render(
      <App
        loadScript={() => Promise.resolve()}
        fetchPlaces={fixture}
        loadReviews={async () => []}
        submitReview={submitReview}
      />,
    );
    await waitFor(() => expect(markerClicks).toHaveLength(IMPORTED_PLACES.length));

    act(() => markerClicks[0]());
    await userEvent.click(await screen.findByRole('tab', { name: /방문 후기/ }));
    await userEvent.click(await screen.findByRole('button', { name: '첫 후기 쓰기' }));

    await userEvent.type(
      screen.getByRole('textbox'),
      '물놀이터는 6월 첫 주부터 열었어요. 수건 꼭 챙기세요.',
    );
    await userEvent.click(screen.getByRole('button', { name: '보내기' }));

    // 어느 장소에 쓰는지가 화면을 타고 끝까지 전해져야 합니다.
    expect(submitReview).toHaveBeenCalledWith({
      placeId: IMPORTED_PLACES[0].id,
      body: '물놀이터는 6월 첫 주부터 열었어요. 수건 꼭 챙기세요.',
      photos: [],
    });
  });

  it('핀에서 정보 고치기까지 이어진다', async () => {
    const submitEdit = vi.fn(async (_draft: PlaceEditDraft) => ({ ok: true as const }));
    render(
      <App
        loadScript={() => Promise.resolve()}
        fetchPlaces={fixture}
        loadReviews={async () => []}
        submitEdit={submitEdit}
      />,
    );
    await waitFor(() => expect(markerClicks).toHaveLength(IMPORTED_PLACES.length));

    act(() => markerClicks[0]());
    await userEvent.click(await screen.findByRole('button', { name: '정보가 달라졌나요?' }));

    const group = await screen.findByRole('radiogroup', { name: '기저귀 갈이대' });
    await userEvent.click(within(group).getByRole('radio', { name: '없음' }));
    await userEvent.click(screen.getByRole('button', { name: '보내기' }));

    // 어느 장소를 고치는지가 화면을 타고 끝까지 전해져야 합니다.
    expect(submitEdit.mock.calls[0][0]).toMatchObject({
      placeId: IMPORTED_PLACES[0].id,
      categorySlug: IMPORTED_PLACES[0].categorySlug,
      changes: { changingTable: { from: true, to: false } },
    });
  });

  it('정정을 보내면 지금은 그대로라고 알려준다', async () => {
    render(
      <App
        loadScript={() => Promise.resolve()}
        fetchPlaces={fixture}
        loadReviews={async () => []}
        submitEdit={async () => ({ ok: true })}
      />,
    );
    await waitFor(() => expect(markerClicks).toHaveLength(IMPORTED_PLACES.length));

    act(() => markerClicks[0]());
    await userEvent.click(await screen.findByRole('button', { name: '정보가 달라졌나요?' }));

    const group = await screen.findByRole('radiogroup', { name: '기저귀 갈이대' });
    await userEvent.click(within(group).getByRole('radio', { name: '없음' }));
    await userEvent.click(screen.getByRole('button', { name: '보내기' }));

    /*
     * 보낸 뒤 지도가 그대로인 것을 보고 실패한 줄 알면 같은 제안을 몇 번씩
     * 보냅니다. 후기와 달리 "지도에 안 보인다"가 아니라 "지금 값 그대로"가
     * 맞는 말입니다 -- 장소는 이미 지도에 있으니까요.
     */
    expect(await screen.findByRole('status')).toHaveTextContent(/지금 내용 그대로/);

    /*
     * 폼도 닫혀야 합니다. 열린 채로 알림만 뜨면 보낸 것인지 아닌지 알 수
     * 없어서 한 번 더 누르게 되고, 같은 제안이 두 건 쌓입니다.
     *
     * 보내기 버튼으로 확인하지 않습니다. 보내는 동안 글자가 "보내는 중"으로
     * 바뀌어서, 폼이 그대로 열려 있어도 그 이름으로는 안 잡힙니다. 폼에만
     * 있는 것을 봐야 합니다.
     */
    expect(screen.queryByRole('radiogroup', { name: '기저귀 갈이대' })).not.toBeInTheDocument();
  });

  it('핀에서 폐업 신고까지 이어진다', async () => {
    const submitEdit = vi.fn(async (_draft: PlaceEditDraft) => ({ ok: true as const }));
    render(
      <App
        loadScript={() => Promise.resolve()}
        fetchPlaces={fixture}
        loadReviews={async () => []}
        submitEdit={submitEdit}
      />,
    );
    await waitFor(() => expect(markerClicks).toHaveLength(IMPORTED_PLACES.length));

    act(() => markerClicks[0]());
    await userEvent.click(await screen.findByRole('button', { name: '문을 닫았나요?' }));

    await userEvent.type(
      screen.getByRole('textbox'),
      '지난주에 갔더니 임대 안내문이 붙어 있었어요.',
    );
    await userEvent.click(screen.getByRole('button', { name: '보내기' }));

    // 정정과 같은 경로로 가되 closed로 갑니다. 서버는 이걸 보고 장소를
    // 내릴지 정합니다.
    expect(submitEdit.mock.calls[0][0]).toMatchObject({
      placeId: IMPORTED_PLACES[0].id,
      closed: true,
      changes: {},
      note: '지난주에 갔더니 임대 안내문이 붙어 있었어요.',
    });

    /*
     * 문구가 정정과 다릅니다. "반영할게요"가 아니라 "내릴게요"입니다.
     * 보낸 사람이 무엇을 신고했는지 되짚어주지 않으면 어느 쪽을 보냈는지
     * 헷갈립니다.
     */
    expect(await screen.findByRole('status')).toHaveTextContent(/확인하고 내릴게요/);

    // 폼도 닫혀야 합니다. 열린 채로 알림만 뜨면 보낸 것인지 몰라 한 번 더
    // 누르게 되고, 같은 신고가 두 건 쌓입니다.
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });

  it('보내고 나면 승인 전에는 안 보인다고 알려준다', async () => {
    render(
      <App
        loadScript={() => Promise.resolve()}
        fetchPlaces={fixture}
        loadReviews={async () => []}
        submitReview={async () => ({ ok: true })}
      />,
    );
    await waitFor(() => expect(markerClicks).toHaveLength(IMPORTED_PLACES.length));

    act(() => markerClicks[0]());
    await userEvent.click(await screen.findByRole('tab', { name: /방문 후기/ }));
    await userEvent.click(await screen.findByRole('button', { name: '첫 후기 쓰기' }));
    await userEvent.type(screen.getByRole('textbox'), '기저귀 갈이대가 새로 생겼어요.');
    await userEvent.click(screen.getByRole('button', { name: '보내기' }));

    /*
     * 이 말이 없으면 다음에 열었을 때 자기 글이 없는 걸 보고 "무시당했다"가
     * 됩니다. 한 번 그렇게 판정되면 두 번째 후기는 없습니다.
     */
    const said = await screen.findByRole('status');
    expect(said).toHaveTextContent(/지도에 안 보여요/);
    // 시트는 열린 채로 둡니다. 완료 화면으로 튕기면 방금 있던 자리를 다시 찾아야 합니다.
    expect(screen.getByRole('complementary')).toBeInTheDocument();
    /*
     * 그래서 시트 바로 위에 답니다. 오랫동안 화면 맨 위에 떴는데, 누른
     * 자리가 화면 아래라 답이 500px 떨어진 곳에 있었습니다.
     */
    expect(document.querySelector('.app__toast')).toHaveClass('app__toast--over-sheet');
  });

  it('후기 쓰기를 그만두면 보던 자리로 돌아온다', async () => {
    render(
      <App loadScript={() => Promise.resolve()} fetchPlaces={fixture} loadReviews={async () => []} />,
    );
    await waitFor(() => expect(markerClicks).toHaveLength(IMPORTED_PLACES.length));

    act(() => markerClicks[0]());
    await userEvent.click(await screen.findByRole('tab', { name: /방문 후기/ }));
    await userEvent.click(await screen.findByRole('button', { name: '첫 후기 쓰기' }));
    await userEvent.click(screen.getByRole('button', { name: '그만두기' }));

    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(screen.getByRole('complementary')).toBeInTheDocument();
  });

  it('장소를 등록할 수 있다고 알려준다', async () => {
    renderApp();

    // 여러 사람이 정보를 보태는 것이 이 서비스의 전부입니다.
    // 보탤 수 있다는 사실을 모르면 아무 일도 일어나지 않습니다.
    expect(await screen.findByRole('button', { name: '장소 등록' })).toBeInTheDocument();
  });

  it('등록 버튼을 누르면 아는 것부터 묻는다', async () => {
    renderWithMap();

    await userEvent.click(await screen.findByRole('button', { name: '장소 등록' }));

    // 위치를 먼저 물으면 집에서 넣는 사람은 우편번호를 몰라 막힙니다.
    expect(await screen.findByRole('dialog', { name: '장소 등록' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: '어떤 곳이에요?' })).toBeInTheDocument();
  });

  it('등록하는 동안에는 필터 칩과 등록 버튼을 감춘다', async () => {
    renderWithMap();
    await userEvent.click(await screen.findByRole('button', { name: '장소 등록' }));

    // 지도 위에 뜨는 것끼리 엄지가 닿는 자리를 두고 경쟁하면 잘못 누릅니다.
    expect(screen.queryByRole('button', { name: '카페' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '장소 등록' })).not.toBeInTheDocument();
  });

  it('그만두면 지도로 돌아온다', async () => {
    renderWithMap();
    await userEvent.click(await screen.findByRole('button', { name: '장소 등록' }));

    await userEvent.click(screen.getByRole('button', { name: '그만두기' }));

    expect(await screen.findByRole('button', { name: '카페' })).toBeInTheDocument();
  });

  it('상세를 여는 동안에는 필터 칩을 감춘다', async () => {
    renderWithMap();
    await waitFor(() => expect(markerClicks.length).toBeGreaterThan(0));

    act(() => markerClicks[0]());

    // 시트와 칩이 겹치면 화면 아래쪽이 어지러워집니다.
    expect(screen.queryByRole('button', { name: '카페' })).not.toBeInTheDocument();
  });

  it('상세를 닫으면 필터 칩이 돌아온다', async () => {
    renderWithMap();
    await waitFor(() => expect(markerClicks.length).toBeGreaterThan(0));
    act(() => markerClicks[0]());

    await userEvent.click(await screen.findByRole('button', { name: '닫기' }));

    expect(await screen.findByRole('button', { name: '카페' })).toBeInTheDocument();
  });

  it('넘겨주지 않으면 승인된 장소를 DB에서 읽는다', async () => {
    vi.stubEnv('VITE_SUPABASE_URL', 'https://project.supabase.co');
    vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', 'sb_publishable_값');
    const fetchMock = vi.fn(async (_url: string) => ({
      ok: true,
      status: 200,
      json: async () => [],
    }));
    vi.stubGlobal('fetch', fetchMock);

    /*
     * 다른 테스트가 모두 fetchPlaces를 넣어주기 때문에, 이걸 두지 않으면
     * 기본값이 무엇을 하는지 아무도 보지 않게 됩니다. 지금까지 지도가
     * csv에서 만든 파일만 보고 있었다는 사실도 그래서 오래 안 보였습니다.
     */
    render(<App loadScript={neverResolves} />);

    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    const [url] = fetchMock.mock.calls[0];
    expect(url).toContain('/rest/v1/places?');
    expect(url).toContain('status=eq.approved');
  });

  it('지도를 가리는 온보딩 없이 바로 지도를 보여준다', () => {
    renderApp();

    // 첫 화면의 유일한 목적은 "지금 여기 근처"를 보는 것입니다.
    // 시작하기 같은 관문을 두면 3초 안에 답을 얻을 수 없습니다.
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    // 상세 시트도 뜨면 안 됩니다. 등록 폼과 달리 dialog가 아니라 따로 셉니다.
    expect(screen.queryByRole('complementary')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /시작/ })).not.toBeInTheDocument();
  });
});

/**
 * 관리자가 등록하면 승인 줄을 건너뜁니다.
 *
 * 지도 화면에는 관리자용 버튼이 하나도 없습니다. 갈리는 것은 제출을 어느
 * 경로로 보내느냐 하나뿐이고, 승인을 건너뛸지는 서버가 토큰을 확인해서
 * 정합니다. 여기서 보는 것은 "어느 문을 두드렸나"까지입니다.
 */
describe('App 관리자 직접 등록', () => {
  /** 첫 단계를 통과한 상태로 시작합니다. 폼을 손으로 채우는 것은 다른 테스트가 봅니다. */
  const seedDraft = () =>
    sessionStorage.setItem(
      'london-playtime:draft',
      JSON.stringify({
        location: { lat: 51.5296, lng: -0.0553 },
        address: 'E2 9PA',
        name: 'Young V&A',
        categorySlug: 'museum',
        summary: '아이가 직접 만지고 놀 수 있는 전시가 많아요.',
        link: '',
        attributes: {},
      }),
    );

  const submitThrough = async () => {
    await userEvent.click(await screen.findByRole('button', { name: '장소 등록' }));
    await userEvent.click(await screen.findByRole('button', { name: '다음' }));
    await userEvent.click(await screen.findByRole('button', { name: '다음' }));
    await userEvent.click(await screen.findByRole('button', { name: '보내기' }));
  };

  afterEach(() => {
    sessionStorage.clear();
  });

  it('관리자면 승인을 건너뛰는 경로로 보낸다', async () => {
    seedDraft();
    const fetchMock = vi.fn(async (path: string) => {
      void path;
      return { ok: true, status: 201, json: async () => ({}) };
    });
    vi.stubGlobal('fetch', fetchMock);
    const anonymous = vi.fn(async () => ({ ok: true as const }));

    render(
      <App
        loadScript={() => Promise.resolve()}
        fetchPlaces={fixture}
        submitPlace={anonymous}
        resumeAdmin={async () => '토큰값'}
      />,
    );
    await submitThrough();

    await waitFor(() =>
      expect(fetchMock.mock.calls.map(([path]) => path)).toContain('/api/admin/places'),
    );
    // 평소 경로로도 함께 보내면 같은 장소가 둘이 됩니다.
    expect(anonymous).not.toHaveBeenCalled();
  });

  it('관리자에게는 바로 올라간다고 미리 알린다', async () => {
    seedDraft();
    render(
      <App
        loadScript={() => Promise.resolve()}
        fetchPlaces={fixture}
        submitPlace={async () => ({ ok: true })}
        resumeAdmin={async () => '토큰값'}
      />,
    );

    await userEvent.click(await screen.findByRole('button', { name: '장소 등록' }));
    await userEvent.click(await screen.findByRole('button', { name: '다음' }));
    await userEvent.click(await screen.findByRole('button', { name: '다음' }));

    // 문구가 SubmitFlow까지 실제로 이어지는지는 여기서만 봅니다. 양쪽을
    // 따로 시험하면 App이 안 넘겨줘도 둘 다 통과합니다.
    expect(await screen.findByText('보내면 바로 지도에 올라가요.')).toBeInTheDocument();
  });

  it('관리자가 아니면 평소 경로로 보낸다', async () => {
    seedDraft();
    const fetchMock = vi.fn(async (path: string) => {
      void path;
      return { ok: true, status: 201, json: async () => ({}) };
    });
    vi.stubGlobal('fetch', fetchMock);
    const anonymous = vi.fn(async () => ({ ok: true as const }));

    render(
      <App
        loadScript={() => Promise.resolve()}
        fetchPlaces={fixture}
        submitPlace={anonymous}
        resumeAdmin={async () => null}
      />,
    );
    await submitThrough();

    await waitFor(() => expect(anonymous).toHaveBeenCalledTimes(1));
    expect(fetchMock.mock.calls.map(([path]) => path)).not.toContain('/api/admin/places');
  });

  it('바로 올라간 장소는 지도에 나오도록 목록을 다시 받는다', async () => {
    seedDraft();
    const fetchPlaces = vi.fn(fixture);
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: true, status: 201, json: async () => ({}) })),
    );

    render(
      <App
        loadScript={() => Promise.resolve()}
        fetchPlaces={fetchPlaces}
        resumeAdmin={async () => '토큰값'}
      />,
    );
    await waitFor(() => expect(fetchPlaces).toHaveBeenCalledTimes(1));

    await submitThrough();

    // 승인 줄을 건너뛰었으니 이미 지도에 있는 장소입니다. 다시 안 받으면
    // 방금 넣은 곳이 안 보여서 등록이 안 된 것처럼 보입니다.
    await waitFor(() => expect(fetchPlaces).toHaveBeenCalledTimes(2));
  });

  it('승인 대기로 들어간 장소는 목록을 다시 받지 않는다', async () => {
    seedDraft();
    const fetchPlaces = vi.fn(fixture);

    render(
      <App
        loadScript={() => Promise.resolve()}
        fetchPlaces={fetchPlaces}
        submitPlace={async () => ({ ok: true })}
        resumeAdmin={async () => null}
      />,
    );
    await waitFor(() => expect(fetchPlaces).toHaveBeenCalledTimes(1));

    await submitThrough();

    // 지도에 나올 것이 없습니다. 다시 받아봐야 같은 목록이고, 요청만 한 번 더 나갑니다.
    expect(await screen.findByText('고마워요. 잘 받았어요.')).toBeInTheDocument();
    expect(fetchPlaces).toHaveBeenCalledTimes(1);
  });
});

/*
 * 목록을 못 받은 것과 걸러져서 빈 것은 다른 화면이어야 합니다.
 *
 * 둘 다 빈 지도로 두면 「칩을 다시 눌러보세요」와 「다시 열어보세요」 중
 * 어느 답도 못 줍니다. 링크로 장소 하나를 받고 들어온 사람에게는 이 화면이
 * 「그 장소가 없어졌다」로 읽힙니다.
 */
describe('장소 목록을 못 받았을 때', () => {
  const failing = () => Promise.reject(new Error('연결이 끊겼어요.'));

  it('못 불러왔다고 말하고 다시 부를 길을 준다', async () => {
    render(<App loadScript={() => Promise.resolve()} fetchPlaces={failing} />);

    expect(await screen.findByText('장소를 못 불러왔어요.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '다시 시도' })).toBeInTheDocument();
  });

  it('불러오는 중에는 아무 말도 하지 않는다', async () => {
    // 목록이 오기 전에 「못 불러왔어요」를 띄우면 곧 핀이 돋아나면서
    // 방금 한 말이 거짓이 됩니다. emptyFilter가 status를 함께 보는 것과 같은 이유입니다.
    render(<App loadScript={() => Promise.resolve()} fetchPlaces={() => new Promise(() => {})} />);
    await act(async () => {});

    expect(screen.queryByText('장소를 못 불러왔어요.')).not.toBeInTheDocument();
  });

  it('다시 시도를 누르면 다시 부르고, 받아오면 안내가 사라진다', async () => {
    let attempt = 0;
    const fetchPlaces = vi.fn(() => {
      attempt += 1;
      return attempt === 1 ? failing() : fixture();
    });

    render(<App loadScript={() => Promise.resolve()} fetchPlaces={fetchPlaces} />);
    await screen.findByText('장소를 못 불러왔어요.');

    await userEvent.click(screen.getByRole('button', { name: '다시 시도' }));

    await waitFor(() => expect(fetchPlaces).toHaveBeenCalledTimes(2));
    await waitFor(() =>
      expect(screen.queryByText('장소를 못 불러왔어요.')).not.toBeInTheDocument(),
    );
  });
});

/*
 * 링크를 받고 왔는데 그 장소가 없을 때.
 *
 * 승인이 취소됐거나, 폐업으로 내려갔거나, 메신저에서 주소가 잘린 경우입니다.
 * 화면은 셋을 구별할 수 없어서 「~수 있어요」까지만 말합니다.
 */
describe('링크의 장소를 못 찾았을 때', () => {
  // <br>로 두 줄이라 문단 전체를 문자열로 맞출 수 없습니다.
  const MISSING = /링크에 적힌 곳을 못 찾았어요/;
  const openLink = (id: string) => window.history.replaceState(null, '', `/place/${id}`);

  it('안내를 띄우고 주소에서 죽은 id를 걷는다', async () => {
    // 안 걷으면 새로고침이나 뒤로가기마다 같은 실패가 되살아납니다.
    openLink('없는-장소');
    renderWithMap();

    expect(await screen.findByText(MISSING)).toBeInTheDocument();
    expect(window.location.pathname).toBe('/');
  });

  it('불러오는 중에는 아직 아무 말도 하지 않는다', async () => {
    /*
     * 목록이 오기 전에는 어떤 id도 못 찾습니다. 여기서 단정하면 모든 공유
     * 링크가 열자마자 「못 찾았어요」를 한 번 깜빡입니다.
     */
    openLink('dishoom');
    render(<App loadScript={() => Promise.resolve()} fetchPlaces={() => new Promise(() => {})} />);
    await act(async () => {});

    expect(screen.queryByText(MISSING)).not.toBeInTheDocument();
  });

  it('짧게 줄이기 전에 나간 전체 주소도 그대로 연다', async () => {
    /*
     * 주소를 줄인 것은 나중 일입니다. 그 전에 나간 링크가 이미 단톡방에
     * 돌아다니고 있고, 그걸 죽이면 우리가 못 고치는 자리에서 깨집니다.
     */
    openLink('dishoom-covent-garden');
    renderWithMap();

    expect(
      await screen.findByRole('heading', { name: 'Dishoom Covent Garden' }),
    ).toBeInTheDocument();
    expect(screen.queryByText(MISSING)).not.toBeInTheDocument();
  });

  it('있는 장소면 시트를 열고 아무 말도 안 한다', async () => {
    openLink('dishoom');
    renderWithMap();

    expect(await screen.findByRole('heading', { name: 'Dishoom Covent Garden' })).toBeInTheDocument();
    expect(screen.queryByText(MISSING)).not.toBeInTheDocument();
  });

  it('시트가 열려 있는 동안에는 필터를 못 건드린다', async () => {
    /*
     * 그래서 「목록에 있는데 필터에서 빠진 장소」를 따로 다루지 않습니다.
     * 그 상태가 만들어지지 않습니다. 시트 위에 필터를 두게 되면 이 테스트가
     * 먼저 깨지고, 그때 App의 정리 효과로 돌아가야 합니다.
     */
    openLink('dishoom');
    renderWithMap();
    await screen.findByRole('heading', { name: 'Dishoom Covent Garden' });

    expect(screen.queryByRole('button', { name: '카페' })).toBeNull();
  });

  it('핀을 고르면 안내가 걷힌다', async () => {
    openLink('없는-장소');
    renderWithMap();
    await screen.findByText(MISSING);

    act(() => markerClicks[0]?.());

    await waitFor(() => expect(screen.queryByText(MISSING)).not.toBeInTheDocument());
  });
});

/*
 * 장소 하나를 남에게 보내기.
 *
 * 이 기능의 값은 링크가 그 장소를 열어준다는 데 있습니다. 그래서 여기서
 * 보는 것은 「무엇을 보내는가」입니다 -- 이름과, 지금 보던 주소가 아니라
 * 새로 만든 주소.
 */
describe('공유', () => {
  const first = IMPORTED_PLACES[0];

  const openFirstSheet = async () => {
    renderWithMap();
    await waitFor(() => expect(markerClicks).toHaveLength(IMPORTED_PLACES.length));
    act(() => markerClicks[0]());
    await screen.findByRole('complementary', { name: first.name });
  };

  afterEach(() => {
    delete (navigator as { share?: unknown }).share;
    delete (navigator as { clipboard?: unknown }).clipboard;
  });

  const give = (name: string, value: unknown) =>
    Object.defineProperty(navigator, name, { value, configurable: true });

  it('공유 시트에 이름과 그 장소 주소를 넘긴다', async () => {
    const share = vi.fn(async () => {});
    give('share', share);
    await openFirstSheet();

    await userEvent.click(screen.getByRole('button', { name: '공유' }));

    await waitFor(() =>
      expect(share).toHaveBeenCalledWith({
        title: first.name,
        text: shareText(first.name, placeShareUrl(first.id, window.location.origin)),
      }),
    );
  });

  it('보던 주소에 달린 것을 가져가지 않는다', async () => {
    /*
     * 이 서비스에는 ?debug가 있습니다. location.href를 이어 붙여 만들면
     * 디버그로 보던 사람이 던진 링크가 받는 사람 전원을 디버그 모드로
     * 들여보냅니다.
     */
    const share = vi.fn(async (data: { text?: string }) => void data);
    give('share', share);
    window.history.replaceState(null, '', '/?debug');
    await openFirstSheet();

    await userEvent.click(screen.getByRole('button', { name: '공유' }));

    await waitFor(() =>
      expect(share).toHaveBeenCalledWith(
        expect.objectContaining({
          text: expect.stringContaining(placeShareUrl(first.id, window.location.origin)),
        }),
      ),
    );
    expect(share.mock.calls[0]?.[0].text).not.toContain('debug');
  });

  it('공유 시트가 없으면 복사하고 한 줄로 알린다', async () => {
    // 복사는 시각 신호 말고는 일어난 일을 알 방법이 없습니다.
    const writeText = vi.fn(async () => {});
    give('clipboard', { writeText });
    await openFirstSheet();

    await userEvent.click(screen.getByRole('button', { name: '공유' }));

    expect(await screen.findByRole('status')).toHaveTextContent('링크를 복사했어요');
    expect(writeText).toHaveBeenCalledWith(
      shareText(first.name, placeShareUrl(first.id, window.location.origin)),
    );
  });

  it('사용자가 공유를 그만두면 아무 말도 하지 않는다', async () => {
    /*
     * 스스로 닫은 사람에게 「복사했어요」는 안 한 일을 했다는 거짓말이고,
     * 「실패했어요」는 자기 행동을 실패로 규정당하는 것입니다.
     */
    const abort = new Error('닫음');
    abort.name = 'AbortError';
    give('share', vi.fn(async () => { throw abort; }));
    give('clipboard', { writeText: vi.fn(async () => {}) });
    await openFirstSheet();

    await userEvent.click(screen.getByRole('button', { name: '공유' }));

    await act(async () => {});
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
  });
});

describe('속성 필터', () => {
  /** 기본 장소 하나를 본떠서 분류와 속성만 갈아끼웁니다. */
  const rows = (...specs: Array<[string, string, Record<string, unknown>]>) =>
    Promise.resolve(
      specs.map(([id, categorySlug, attributes]) => ({
        ...IMPORTED_PLACES[0],
        id,
        name: id,
        categorySlug,
        attributes: attributes as (typeof IMPORTED_PLACES)[0]['attributes'],
      })),
    );

  const show = (places: () => Promise<(typeof IMPORTED_PLACES)[0][]>) =>
    render(<App loadScript={() => Promise.resolve()} fetchPlaces={places} />);

  const chip = (name: RegExp | string) => screen.getByRole('button', { name });
  const noChip = (name: RegExp) => expect(screen.queryByRole('button', { name })).toBeNull();

  const cafes = () =>
    rows(
      ['에어컨 있는 카페', 'cafe', { airConditioning: true }],
      ['에어컨 없는 카페', 'cafe', { airConditioning: false }],
      ['안 적힌 카페', 'cafe', {}],
    );

  it('분류를 고르기 전에는 속성 칩이 없다', async () => {
    show(cafes);
    await screen.findByRole('button', { name: '카페' });

    /*
     * 첫 화면이 이 상태입니다. 아무것도 안 고른 사람에게까지 띠를 두껍게
     * 하면 지도를 가장 많이 잃는 순간에 가장 많이 가립니다.
     */
    noChip(/에어컨/);
  });

  it('분류를 고르면 그 분류에서 물어보는 것만 뜬다', async () => {
    show(cafes);
    await userEvent.click(await screen.findByRole('button', { name: '카페' }));

    expect(chip(/에어컨/)).toBeInTheDocument();
    // 공원 것은 안 뜹니다. 무엇을 그릴지는 정의가 정합니다.
    noChip(/모래놀이/);
  });

  it('아무도 안 적은 곳은 세지 않는다', async () => {
    show(cafes);
    await userEvent.click(await screen.findByRole('button', { name: '카페' }));

    // 셋 중 하나만 「있음」입니다. 「없음」과 「모름」이 함께 빠집니다.
    expect(chip(/에어컨/)).toHaveAccessibleName('에어컨, 1곳');
  });

  it('칩을 켤 때는 아무 말도 하지 않는다', async () => {
    show(cafes);
    await userEvent.click(await screen.findByRole('button', { name: '카페' }));

    await userEvent.click(chip(/에어컨/));

    /*
     * 「확인된 곳만 보여요」를 띄워봤다가 걷었습니다. 맞는 말이지만 그
     * 순간 아무도 안 물어본 것에 답합니다 -- 칩을 누른 사람은 에어컨 있는
     * 곳을 보여달라고 한 것이지 데이터가 얼마나 찼는지를 물은 것이
     * 아닙니다. 그 말이 정말 필요한 순간은 지도가 텅 빌 때뿐이고, 그건
     * 아래 테스트의 카드가 맡습니다.
     */
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
  });

  it('분류를 바꾸면 그 분류에 없는 칩은 걸러내지 않는다', async () => {
    show(() =>
      rows(['카페', 'cafe', { groupTable: 'roomy' }], ['공원', 'park', { sandPlay: true }]),
    );
    await userEvent.click(await screen.findByRole('button', { name: '카페' }));
    await userEvent.click(chip(/단체모임/));

    await userEvent.click(chip('카페'));
    await userEvent.click(chip('공원·야외놀이터'));

    /*
     * 카페에서 켠 칩이 공원에는 없습니다. 그대로 걸러버리면 공원 핀이 0이
     * 되는데 화면에는 그 이유가 어디에도 없습니다. 등록 폼이 세션 H에
     * 정확히 그 모양으로 막혔습니다.
     */
    noChip(/단체모임/);
    expect(screen.getByRole('status')).not.toHaveTextContent('아직 없어요');
  });

  it('분류를 빼다가 남는 곳이 없어지면 분류 탓을 하지 않는다', async () => {
    show(() =>
      rows(
        ['에어컨 없는 카페', 'cafe', { airConditioning: false }],
        ['에어컨 있는 뮤지엄', 'museum', { airConditioning: true }],
      ),
    );
    await userEvent.click(await screen.findByRole('button', { name: '카페' }));
    await userEvent.click(chip('뮤지엄·갤러리'));
    await userEvent.click(chip(/에어컨/));

    // 뮤지엄을 빼면 남는 것이 카페뿐인데, 그 카페는 에어컨이 없습니다.
    await userEvent.click(chip('뮤지엄·갤러리'));

    /*
     * 여기서 「고른 분류에는 아직 등록된 곳이 없어요」는 거짓말입니다.
     * 분류에는 있습니다. 아무도 그 칸을 안 적었을 뿐입니다.
     */
    const status = screen.getByRole('status');
    expect(status).toHaveTextContent('고른 조건을 확인한 곳이 아직 없어요');
    expect(status).not.toHaveTextContent('고른 분류에는');
  });
});

describe('첫 화면 가림막', () => {
  const putVeil = () => {
    const veil = document.createElement('div');
    veil.id = 'veil';
    document.body.append(veil);
  };

  afterEach(() => document.getElementById('veil')?.remove());

  it('타일이 그려지기 전에는 안 걷는다', async () => {
    putVeil();
    renderWithMap();

    // 장소는 곧바로 도착하지만 지도는 아직 회색입니다.
    await waitFor(() => expect(tilesLoaded.length).toBeGreaterThan(0));

    expect(document.getElementById('veil')).not.toBeNull();
  });

  it('지도와 장소가 둘 다 되면 걷는다', async () => {
    putVeil();
    renderWithMap();
    await waitFor(() => expect(tilesLoaded.length).toBeGreaterThan(0));

    act(() => tilesLoaded.forEach((fire) => fire()));

    /*
     * 둘을 한 사건으로 묶은 것이 이 화면의 요점입니다. 지도만 보고 걷으면
     * 핀 없는 지도가 잠깐 보이는데, 그건 로딩 중이 아니라 「여긴 아무것도
     * 없네」로 읽힙니다.
     */
    await waitFor(() => expect(document.getElementById('veil')).toBeNull());
  });

  it('지도를 못 불러와도 걷는다', async () => {
    putVeil();
    // 오류 화면도 보여줘야 하는 화면입니다. 안 걷으면 실패한 사람은
    // 가림막만 보다 8초를 채웁니다.
    renderApp(() => Promise.reject(new Error('안 됨')));

    await waitFor(() => expect(document.getElementById('veil')).toBeNull());
  });
});
