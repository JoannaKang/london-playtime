import {
  createPlacesFetcher,
  fetchApprovedPlaces,
  PlacesUnavailable,
} from './fetchApprovedPlaces';

const config = { url: 'https://project.supabase.co', publishableKey: 'sb_publishable_값' };

const row = (overrides: Record<string, unknown> = {}) => ({
  id: 'scenery',
  schema_version: 1,
  name: 'Scenery',
  address: '171 Union St, London SE1 0LN, UK',
  lat: 51.50366,
  lng: -0.0993,
  category_slug: 'cafe',
  summary: '테이블 간격이 넓어서 유모차 진입이 쉬워요.',
  attributes: { highChair: true },
  tags: [],
  photos: [],
  status: 'approved',
  created_at: '2026-08-04T07:00:00.000Z',
  updated_at: '2026-08-04T07:00:00.000Z',
  ...overrides,
});

const responding = (body: unknown, init: { ok?: boolean; status?: number } = {}) =>
  vi.fn(async () => ({ ok: init.ok ?? true, status: init.status ?? 200, json: async () => body }));

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('fetchApprovedPlaces', () => {
  it('마지막 확인 시각도 함께 달라고 한다', async () => {
    const fetchMock = responding([]);
    vi.stubGlobal('fetch', fetchMock);

    await fetchApprovedPlaces(config);

    /*
     * 이 칸을 안 받아오면 시트가 "언제 적 이야기인지"를 영영 말하지 못합니다.
     * 화면 쪽은 값이 없으면 조용히 아무 말도 안 하도록 만들어져서, 빠져도
     * 아무 데서도 안 터지고 기능만 사라집니다.
     */
    const [url] = fetchMock.mock.calls[0] as unknown as [string];
    expect(url).toContain('facts_checked_at');
  });

  it('승인된 것만 달라고 물어본다', async () => {
    const fetchMock = responding([]);
    vi.stubGlobal('fetch', fetchMock);

    await fetchApprovedPlaces(config);

    const [url] = fetchMock.mock.calls[0] as unknown as [string];
    expect(url).toContain('/rest/v1/places?');
    expect(url).toContain('status=eq.approved');
  });

  it('관리자만 보는 칸은 아예 요청하지 않는다', async () => {
    const fetchMock = responding([]);
    vi.stubGlobal('fetch', fetchMock);

    await fetchApprovedPlaces(config);

    // 정책이 미승인 행을 막아주지만, 안 받는 것과 못 받는 것 중에는
    // 안 받는 쪽이 낫습니다.
    const [url] = fetchMock.mock.calls[0] as unknown as [string];
    expect(url).not.toContain('review_note');
    expect(url).not.toContain('reviewed_at');
    expect(url).not.toContain('geocoded_address');
  });

  it('공개 키를 실어 보낸다', async () => {
    const fetchMock = responding([]);
    vi.stubGlobal('fetch', fetchMock);

    await fetchApprovedPlaces(config);

    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    const headers = init.headers as Record<string, string>;
    expect(headers.apikey).toBe('sb_publishable_값');
    expect(headers.authorization).toBe('Bearer sb_publishable_값');
  });

  it('행을 화면이 쓰는 모양으로 바꿔 준다', async () => {
    vi.stubGlobal('fetch', responding([row()]));

    const places = await fetchApprovedPlaces(config);

    expect(places).toHaveLength(1);
    // 테이블은 snake_case, 화면은 camelCase입니다.
    expect(places[0]).toMatchObject({
      id: 'scenery',
      name: 'Scenery',
      categorySlug: 'cafe',
      location: { lat: 51.50366, lng: -0.0993 },
      status: 'approved',
    });
  });

  it('좌표 없는 행은 버린다', async () => {
    vi.stubGlobal('fetch', responding([row(), row({ id: '좌표없음', lat: null, lng: null })]));

    // 지도에 찍을 수 없는 장소는 이 서비스에 존재할 수 없습니다.
    expect(await fetchApprovedPlaces(config)).toHaveLength(1);
  });

  it('비어 있어도 실패가 아니다', async () => {
    vi.stubGlobal('fetch', responding([]));

    // 승인된 장소가 아직 없는 것뿐입니다.
    expect(await fetchApprovedPlaces(config)).toEqual([]);
  });

  it('거절당하면 이유를 들고 실패한다', async () => {
    vi.stubGlobal('fetch', responding({}, { ok: false, status: 401 }));

    await expect(fetchApprovedPlaces(config)).rejects.toThrow(PlacesUnavailable);
    await expect(fetchApprovedPlaces(config)).rejects.toThrow('401');
  });

  it('연결이 끊겨도 화면이 읽을 수 있는 실패를 준다', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('network'); }));

    // 여기서 새 나가면 화면에는 원인 모를 오류만 남습니다.
    await expect(fetchApprovedPlaces(config)).rejects.toThrow('연결이 끊겼어요.');
  });
});

describe('createPlacesFetcher', () => {
  it('설정이 있으면 그 주소로 부른다', async () => {
    const fetchMock = responding([row()]);
    vi.stubGlobal('fetch', fetchMock);

    const places = await createPlacesFetcher({
      VITE_SUPABASE_URL: 'https://project.supabase.co',
      VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_값',
    })();

    expect(places).toHaveLength(1);
  });

  it('설정을 만들 때가 아니라 부를 때 읽는다', async () => {
    const fetchMock = responding([]);
    vi.stubGlobal('fetch', fetchMock);

    // 이 함수는 App의 모듈 스코프에서 만들어집니다. 만들 때 한 번 읽고
    // 붙잡아 두면 그 시점이 곧 파일을 불러오는 시점이라, 테스트가
    // 환경변수를 갈아끼울 자리가 없어집니다.
    const env: { VITE_SUPABASE_URL?: string; VITE_SUPABASE_PUBLISHABLE_KEY?: string } = {};
    const fetchPlaces = createPlacesFetcher(env);

    env.VITE_SUPABASE_URL = 'https://project.supabase.co';
    env.VITE_SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_값';

    await expect(fetchPlaces()).resolves.toEqual([]);
  });

  it('설정이 없으면 부르지도 않고 그렇게 말한다', async () => {
    const fetchMock = responding([]);
    vi.stubGlobal('fetch', fetchMock);

    // 키 없이 보내면 401이 오는데, 그 문구로는 서버가 죽은 건지
    // 환경변수를 빠뜨린 건지 알 수 없습니다.
    await expect(createPlacesFetcher({})()).rejects.toThrow('설정이 빠져 있어요.');
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
