import { createReviewsFetcher, fetchApprovedReviews, ReviewsUnavailable } from './fetchReviews';

const config = { url: 'https://project.supabase.co', publishableKey: 'sb_publishable_값' };

const row = (overrides: Record<string, unknown> = {}) => ({
  id: 'r1',
  place_id: 'london-fields',
  body: '물놀이터는 6월 첫 주부터 열었어요.',
  photos: [],
  status: 'approved',
  created_at: '2026-06-18T09:00:00.000Z',
  ...overrides,
});

const responding = (body: unknown, init: { ok?: boolean; status?: number } = {}) =>
  vi.fn(async () => ({ ok: init.ok ?? true, status: init.status ?? 200, json: async () => body }));

const urlOf = (fetchMock: ReturnType<typeof responding>) =>
  (fetchMock.mock.calls[0] as unknown as [string])[0];

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('fetchApprovedReviews', () => {
  it('그 장소의 승인된 것만 달라고 물어본다', async () => {
    const fetchMock = responding([]);
    vi.stubGlobal('fetch', fetchMock);

    await fetchApprovedReviews(config, 'london-fields');

    const url = urlOf(fetchMock);
    expect(url).toContain('/rest/v1/place_reviews?');
    expect(url).toContain('place_id=eq.london-fields');
    expect(url).toContain('status=eq.approved');
  });

  it('최신이 위로 오게 물어본다', async () => {
    const fetchMock = responding([]);
    vi.stubGlobal('fetch', fetchMock);

    await fetchApprovedReviews(config, 'london-fields');

    // 가장 최근에 다녀온 사람의 말이 지금 사실에 가깝습니다.
    expect(urlOf(fetchMock)).toContain('order=created_at.desc');
  });

  it('장소 id에 섞인 특수문자를 조건 문법으로 흘리지 않는다', async () => {
    const fetchMock = responding([]);
    vi.stubGlobal('fetch', fetchMock);

    await fetchApprovedReviews(config, 'a,b(c)');

    /*
     * PostgREST에서 쉼표와 괄호는 조건을 잇는 문법입니다. 그대로 넣으면
     * 엉뚱한 장소의 후기가 오거나 조건이 통째로 무너져 전부 옵니다.
     */
    const url = urlOf(fetchMock);
    expect(url).toContain('place_id=eq.a%2Cb%28c%29');
    expect(url).not.toContain('place_id=eq.a,b(c)');
  });

  it('공개 키를 두 자리에 모두 넣는다', async () => {
    const fetchMock = responding([]);
    vi.stubGlobal('fetch', fetchMock);

    await fetchApprovedReviews(config, 'london-fields');

    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    const headers = init.headers as Record<string, string>;
    expect(headers.apikey).toBe(config.publishableKey);
    expect(headers.authorization).toBe(`Bearer ${config.publishableKey}`);
  });

  it('받은 행을 화면이 쓰는 모양으로 준다', async () => {
    vi.stubGlobal('fetch', responding([row(), row({ id: 'r2' })]));

    const reviews = await fetchApprovedReviews(config, 'london-fields');

    expect(reviews.map((review) => review.id)).toEqual(['r1', 'r2']);
    expect(reviews[0].placeId).toBe('london-fields');
  });

  it('모양이 어긋난 행만 빼고 나머지를 준다', async () => {
    vi.stubGlobal('fetch', responding([row(), row({ id: 'r2', body: '' })]));

    // 한 줄이 깨졌다고 목록 전체를 버리면 후기가 통째로 안 보입니다.
    expect(await fetchApprovedReviews(config, 'london-fields')).toHaveLength(1);
  });

  it('연결이 끊기면 우리 문구로 알려준다', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('Failed to fetch');
      }),
    );

    // 브라우저가 던지는 영어 오류를 그대로 보여주면 무엇이 잘못됐는지 모릅니다.
    await expect(fetchApprovedReviews(config, 'x')).rejects.toBeInstanceOf(ReviewsUnavailable);
    await expect(fetchApprovedReviews(config, 'x')).rejects.toThrow('연결이 끊겼어요');
  });

  it('거절당하면 상태 번호를 함께 남긴다', async () => {
    vi.stubGlobal('fetch', responding({}, { ok: false, status: 401 }));

    // 폰에서는 서버 로그를 볼 수 없어서, 번호가 유일한 단서입니다.
    await expect(fetchApprovedReviews(config, 'x')).rejects.toThrow('401');
  });
});

describe('createReviewsFetcher', () => {
  it('설정이 있으면 그 값으로 부른다', async () => {
    const fetchMock = responding([]);
    vi.stubGlobal('fetch', fetchMock);

    await createReviewsFetcher({
      VITE_SUPABASE_URL: 'https://project.supabase.co/',
      VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_값',
    })('london-fields');

    // 끝의 빗금이 남으면 주소에 //가 생깁니다.
    expect(urlOf(fetchMock)).toContain('https://project.supabase.co/rest/v1/place_reviews?');
  });

  it('설정이 없으면 부르지 않고 무엇이 빠졌는지 말한다', async () => {
    const fetchMock = responding([]);
    vi.stubGlobal('fetch', fetchMock);

    // 키 없이 요청하면 401만 돌아옵니다. 그 번호로는 서버가 죽은 건지
    // 환경변수를 빠뜨린 건지 알 수 없습니다.
    await expect(createReviewsFetcher({})('x')).rejects.toThrow('환경변수');
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
