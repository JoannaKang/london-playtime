import handler from './preview';

/**
 * 이 껍데기가 지켜야 하는 것은 하나입니다.
 * 관리자가 아니면 우리 서버가 남의 주소를 열어보지 않는 것.
 *
 * 응답을 다듬지 않고 그대로 올리는 경로라, 아무나 시킬 수 있으면
 * 우리 서버가 남의 심부름꾼이 됩니다.
 */

const oembed = { title: '릴스 제목', author_name: 'cuddlecocoon', thumbnail_url: 'https://x/y.jpg' };

/** auth는 관리자로, 그 밖은 oEmbed 응답으로 답하는 세상. */
const world = (email = 'owner@example.com') =>
  vi.fn(async (url: string) => {
    if (url.includes('/auth/v1/user')) {
      return { ok: true, status: 200, json: async () => ({ email }) };
    }
    return { ok: true, status: 200, text: async () => JSON.stringify(oembed) };
  });

const call = async (request: object) => {
  const sent: { status?: number; payload?: Record<string, unknown> } = {};
  const response = {
    status(code: number) {
      sent.status = code;
      return response;
    },
    json(payload: unknown) {
      sent.payload = payload as Record<string, unknown>;
    },
  };
  await handler(request as never, response as never);
  return sent;
};

const REEL = 'https://www.instagram.com/reel/Cabc123/';

const asAdmin = (extra: object = {}) => ({
  method: 'GET',
  headers: { authorization: 'Bearer 진짜토큰' },
  query: { url: REEL },
  ...extra,
});

/** oEmbed를 부른 주소. auth 호출과 섞이지 않게 골라냅니다. */
const probed = (fetchMock: ReturnType<typeof world>) =>
  (fetchMock.mock.calls as unknown as [string][])
    .map(([url]) => url)
    .filter((url) => url.includes('instagram_oembed'));

beforeEach(() => {
  vi.stubEnv('VITE_SUPABASE_URL', 'https://project.supabase.co');
  vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', 'sb_publishable_값');
  vi.stubEnv('ADMIN_EMAIL', 'owner@example.com');
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('GET /api/admin/preview', () => {
  it('관리자에게 인스타가 준 것을 그대로 준다', async () => {
    vi.stubGlobal('fetch', world());

    const sent = await call(asAdmin());

    expect(sent.status).toBe(200);
    expect(sent.payload?.found).toMatchObject({ authorName: 'cuddlecocoon' });
    // 다듬은 것과 별개로 원본이 있어야 정찰이 됩니다.
    expect(sent.payload?.raw).toEqual(oembed);
  });

  it('토큰이 없으면 인스타를 부르지도 않는다', async () => {
    const fetchMock = world();
    vi.stubGlobal('fetch', fetchMock);

    const sent = await call({ method: 'GET', headers: {}, query: { url: REEL } });

    expect(sent.status).toBe(401);
    expect(probed(fetchMock)).toHaveLength(0);
  });

  it('관리자가 아니면 부르지 않는다', async () => {
    const fetchMock = world('someone@example.com');
    vi.stubGlobal('fetch', fetchMock);

    const sent = await call(asAdmin());

    // 로그인만 한 사람이 우리 서버로 남의 주소를 열게 할 수 있으면 안 됩니다.
    expect(sent.status).toBe(403);
    expect(probed(fetchMock)).toHaveLength(0);
  });

  it('런타임이 주소를 안 풀어줘도 읽는다', async () => {
    const fetchMock = world();
    vi.stubGlobal('fetch', fetchMock);

    await call({
      method: 'GET',
      headers: { authorization: 'Bearer 진짜토큰' },
      url: `/api/admin/preview?url=${encodeURIComponent(REEL)}`,
    });

    expect(probed(fetchMock)[0]).toContain(encodeURIComponent(REEL));
  });

  it('GET이 아니면 받지 않는다', async () => {
    vi.stubGlobal('fetch', world());

    expect((await call({ method: 'POST', headers: {} })).status).toBe(405);
  });

  it('환경변수가 없으면 부르기 전에 멈춘다', async () => {
    vi.stubEnv('ADMIN_EMAIL', '');
    const fetchMock = world();
    vi.stubGlobal('fetch', fetchMock);

    const sent = await call(asAdmin());

    // 이 값이 비면 아무나 통과하거나 아무도 못 들어옵니다. 둘 다 나쁩니다.
    expect(sent.status).toBe(503);
    expect(probed(fetchMock)).toHaveLength(0);
  });

  it('인스타에 닿지 못하면 그렇다고 알린다', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (url.includes('/auth/v1/user')) {
          return { ok: true, status: 200, json: async () => ({ email: 'owner@example.com' }) };
        }
        throw new Error('무너짐');
      }),
    );

    // 인증은 지났고 바깥이 안 되는 상황입니다. 502가 그 말입니다.
    const sent = await call(asAdmin());
    expect(sent.status).toBe(502);
    expect(sent.payload?.message).toBeTruthy();
  });

  it('예상 못 한 예외에도 응답을 남긴다', async () => {
    vi.stubGlobal('fetch', () => {
      throw new Error('예상 못 한 것');
    });

    // 응답 없이 끝나면 관리자는 이유 없는 500 페이지만 봅니다.
    const sent = await call(asAdmin());

    expect(sent.status).toBeGreaterThanOrEqual(500);
    expect(sent.payload).toHaveProperty('message');
  });
});
