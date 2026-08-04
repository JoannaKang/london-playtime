import handler from './decide';

/**
 * 이 껍데기가 지켜야 하는 것은 하나입니다.
 * 관리자가 아니면 장소의 상태가 한 칸도 움직이지 않는 것.
 */

const approve = { id: '37eb2ee8', from: 'pending', decision: 'approve' };

/** auth는 관리자로, PATCH는 한 행 바꾼 것으로 답하는 세상. */
const world = (email = 'owner@example.com', changed: unknown[] = [{ id: '37eb2ee8' }]) =>
  vi.fn(async (url: string) => {
    if (url.includes('/auth/v1/user')) {
      return { ok: true, status: 200, json: async () => ({ email }) };
    }
    return { ok: true, status: 200, json: async () => changed };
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

const asAdmin = (body: unknown = approve) => ({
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

describe('POST /api/admin/decide', () => {
  it('관리자의 판정을 저장한다', async () => {
    vi.stubGlobal('fetch', world());

    expect((await call(asAdmin())).status).toBe(200);
  });

  it('토큰이 없으면 데이터베이스를 부르지도 않는다', async () => {
    const fetchMock = world();
    vi.stubGlobal('fetch', fetchMock);

    const sent = await call({ method: 'POST', headers: {}, body: approve });

    expect(sent.status).toBe(401);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('관리자가 아니면 상태를 바꾸지 않는다', async () => {
    const fetchMock = world('someone@example.com');
    vi.stubGlobal('fetch', fetchMock);

    const sent = await call(asAdmin());

    // 상태를 바꿀 수 있는 유일한 문입니다. 여기서 막지 않으면 아무 데서도
    // 막히지 않습니다.
    expect(sent.status).toBe(403);
    const patched = fetchMock.mock.calls.filter(([url]) => !url.includes('/auth/'));
    expect(patched).toHaveLength(0);
  });

  it('이미 처리된 건이면 알려준다', async () => {
    // PATCH가 아무 행도 안 바꿨습니다.
    vi.stubGlobal('fetch', world('owner@example.com', []));

    const sent = await call(asAdmin());

    expect(sent.status).toBe(409);
    expect(sent.payload).toEqual({ message: '이 건은 이미 처리했어요.' });
  });

  it('본문을 미리 풀어주지 않아도 읽는다', async () => {
    vi.stubGlobal('fetch', world());

    const sent = await call({
      method: 'POST',
      headers: { authorization: 'Bearer 진짜토큰' },
      async *[Symbol.asyncIterator]() {
        yield JSON.stringify(approve);
      },
    });

    expect(sent.status).toBe(200);
  });

  it('POST가 아니면 받지 않는다', async () => {
    vi.stubGlobal('fetch', world());

    expect((await call({ method: 'GET', headers: {} })).status).toBe(405);
  });

  it('환경변수가 없으면 부르기 전에 멈춘다', async () => {
    vi.stubEnv('ADMIN_EMAIL', '');
    const fetchMock = world();
    vi.stubGlobal('fetch', fetchMock);

    expect((await call(asAdmin())).status).toBe(503);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('예상 못 한 예외에도 응답을 남긴다', async () => {
    vi.stubGlobal('fetch', () => {
      throw new Error('예상 못 한 것');
    });

    // 응답 없이 끝나면 관리자는 판정이 됐는지 안 됐는지 알 수 없습니다.
    const sent = await call(asAdmin());

    expect(sent.status).toBeGreaterThanOrEqual(500);
    expect(sent.payload).toHaveProperty('message');
  });
});
