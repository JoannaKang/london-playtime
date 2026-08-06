import handler from './places';

/**
 * 이 껍데기가 지켜야 하는 것은 하나입니다.
 * 관리자가 아니면 승인된 장소가 한 건도 안 생기는 것.
 */

const valid = {
  location: { lat: 51.5128, lng: -0.1274 },
  name: 'Dishoom Covent Garden',
  address: '12 Upper St Martins Lane, London WC2H 9FB',
  categorySlug: 'restaurant',
  summary: '유모차 끌고 들어가도 아무도 눈치 안 주고, 하이체어도 넉넉해요.',
  link: '',
  attributes: {},
};

/** auth는 관리자로, 저장은 성공으로 답하는 세상. */
const world = (email = 'owner@example.com') =>
  vi.fn(async (url: string, init?: RequestInit) => {
    void init;
    if (url.includes('/auth/v1/user')) {
      return { ok: true, status: 200, json: async () => ({ email }) };
    }
    return { ok: true, status: 201, json: async () => [] };
  });

/** places 테이블로 실제로 나간 요청들. */
const inserts = (mock: ReturnType<typeof world>) =>
  mock.mock.calls.filter(([url]) => String(url).includes('/rest/v1/places'));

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

const asAdmin = (body: unknown = valid) => ({
  method: 'POST',
  headers: { authorization: 'Bearer 진짜토큰' },
  body,
});

beforeEach(() => {
  vi.stubEnv('VITE_SUPABASE_URL', 'https://project.supabase.co');
  vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', 'sb_publishable_값');
  vi.stubEnv('SUPABASE_SECRET_KEY', 'sb_secret_값');
  vi.stubEnv('ADMIN_EMAIL', 'owner@example.com');
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('POST /api/admin/places', () => {
  it('관리자가 보낸 장소를 승인된 상태로 넣는다', async () => {
    const fetchMock = world();
    vi.stubGlobal('fetch', fetchMock);

    const sent = await call(asAdmin());

    expect(sent.status).toBe(201);
    expect(sent.payload?.message).toBe('지도에 올렸어요.');

    const body = JSON.parse(String(inserts(fetchMock)[0][1]?.body));
    expect(body.status).toBe('approved');
  });

  it('토큰이 없으면 데이터베이스를 부르지도 않는다', async () => {
    const fetchMock = world();
    vi.stubGlobal('fetch', fetchMock);

    const sent = await call({ method: 'POST', headers: {}, body: valid });

    expect(sent.status).toBe(401);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('관리자가 아니면 아무것도 넣지 않는다', async () => {
    const fetchMock = world('someone@example.com');
    vi.stubGlobal('fetch', fetchMock);

    const sent = await call(asAdmin());

    // 로그인만 하면 누구나 승인 없이 지도에 올릴 수 있게 되는 자리입니다.
    expect(sent.status).toBe(403);
    expect(inserts(fetchMock)).toHaveLength(0);
  });

  it('토큰이 가짜면 아무것도 넣지 않는다', async () => {
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      void init;
      if (url.includes('/auth/v1/user')) return { ok: false, status: 401, json: async () => ({}) };
      return { ok: true, status: 201, json: async () => [] };
    });
    vi.stubGlobal('fetch', fetchMock);

    const sent = await call(asAdmin());

    expect(sent.status).toBe(401);
    expect(inserts(fetchMock)).toHaveLength(0);
  });

  it('관리자가 아니면 본문을 읽지도 않는다', async () => {
    const fetchMock = world('someone@example.com');
    vi.stubGlobal('fetch', fetchMock);

    const sent = await call({
      method: 'POST',
      headers: { authorization: 'Bearer 남의토큰' },
      body: { name: '' },
    });

    // 검증 문구는 그 자체가 우리 규칙을 알려주는 정보입니다. 이름이
    // 비었다는 사실을 관리자 아닌 사람에게 알려줄 이유가 없습니다.
    expect(sent.status).toBe(403);
    expect(sent.payload?.message).toBe('권한이 없어요.');
  });

  it('GET으로는 부를 수 없다', async () => {
    const fetchMock = world();
    vi.stubGlobal('fetch', fetchMock);

    const sent = await call({ method: 'GET', headers: { authorization: 'Bearer 진짜토큰' } });

    expect(sent.status).toBe(405);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('관리자라도 내용이 틀리면 넣지 않는다', async () => {
    const fetchMock = world();
    vi.stubGlobal('fetch', fetchMock);

    const sent = await call(asAdmin({ ...valid, location: null }));

    expect(sent.status).toBe(400);
    expect(inserts(fetchMock)).toHaveLength(0);
  });

  it('환경변수가 없으면 받지 않는다', async () => {
    vi.stubEnv('ADMIN_EMAIL', '');
    const fetchMock = world();
    vi.stubGlobal('fetch', fetchMock);

    const sent = await call(asAdmin());

    // ADMIN_EMAIL이 빠진 채로 통과시키면 누구나 관리자가 됩니다.
    expect(sent.status).toBe(503);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
