import handler from './queue';

/**
 * 이 껍데기가 지켜야 하는 것은 하나입니다.
 * 관리자가 아니면 미승인 제출이 한 줄도 나가지 않는 것.
 *
 * 비밀 키는 접근 규칙을 건너뜁니다. 그래서 여기서 막지 않으면 아무 데서도
 * 막히지 않습니다.
 */

const row = {
  id: '37eb2ee8',
  schema_version: 1,
  name: 'Scenery',
  address: '171 Union St, London SE1 0LN, UK',
  lat: 51.50366,
  lng: -0.0993,
  category_slug: 'cafe',
  summary: '스페셜티커피 종류가 다양해요.',
  attributes: {},
  tags: [],
  photos: [],
  status: 'pending',
  created_at: '2026-08-04T07:31:10.261125+00:00',
  updated_at: '2026-08-04T07:31:10.261125+00:00',
};

/** auth는 관리자로, rest는 행 하나로 답하는 세상. */
const world = (email = 'owner@example.com') =>
  vi.fn(async (url: string) => {
    if (url.includes('/auth/v1/user')) {
      return { ok: true, status: 200, json: async () => ({ email }) };
    }
    return { ok: true, status: 200, json: async () => [row] };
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

const asAdmin = (extra: object = {}) => ({
  method: 'GET',
  headers: { authorization: 'Bearer 진짜토큰' },
  ...extra,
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

describe('GET /api/admin/queue', () => {
  it('관리자에게 대기 중인 제출을 준다', async () => {
    vi.stubGlobal('fetch', world());

    const sent = await call(asAdmin());

    expect(sent.status).toBe(200);
    expect(sent.payload?.places).toMatchObject([{ id: '37eb2ee8' }]);
  });

  it('토큰이 없으면 데이터베이스를 부르지도 않는다', async () => {
    const fetchMock = world();
    vi.stubGlobal('fetch', fetchMock);

    const sent = await call({ method: 'GET', headers: {} });

    expect(sent.status).toBe(401);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('관리자가 아니면 한 줄도 주지 않는다', async () => {
    vi.stubGlobal('fetch', world('someone@example.com'));

    const sent = await call(asAdmin());

    // 로그인만 했다고 미승인 제출을 볼 수 있으면 승인 절차가 없는 것과 같습니다.
    expect(sent.status).toBe(403);
    expect(sent.payload).not.toHaveProperty('places');
  });

  it('주소로 받은 줄 이름을 조회에 반영한다', async () => {
    const fetchMock = world();
    vi.stubGlobal('fetch', fetchMock);

    await call(asAdmin({ query: { status: 'reviewed' } }));

    const target = (fetchMock.mock.calls.at(-1) as unknown as [string])[0];
    expect(target).toContain('reviewed_at.desc');
  });

  it('런타임이 주소를 안 풀어줘도 읽는다', async () => {
    const fetchMock = world();
    vi.stubGlobal('fetch', fetchMock);

    // 어느 쪽인지 가정하지 않습니다. 그 가정 하나가 틀려서 함수가 통째로
    // 죽는 일을 이미 겪었습니다.
    await call(asAdmin({ url: '/api/admin/queue?status=reviewed' }));

    const target = (fetchMock.mock.calls.at(-1) as unknown as [string])[0];
    expect(target).toContain('reviewed_at.desc');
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
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('예상 못 한 예외에도 응답을 남긴다', async () => {
    vi.stubGlobal('fetch', () => {
      throw new Error('예상 못 한 것');
    });

    const sent = await call(asAdmin());

    expect(sent.status).toBeGreaterThanOrEqual(500);
    expect(sent.payload).toHaveProperty('message');
  });
});
