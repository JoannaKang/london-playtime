import handler from './cleanup';

/**
 * 이 껍데기가 지켜야 하는 것은 하나입니다.
 * 비밀을 모르는 사람이 삭제를 돌리지 못하는 것.
 *
 * 크론이 부른다고 해서 크론만 부를 수 있는 것이 아닙니다. 이 주소는
 * 인터넷에 열려 있고, 그 함수는 저장소의 파일을 지웁니다.
 */

/** 저장소는 빈 목록으로, 후기도 빈 목록으로 답하는 세상. */
const world = () =>
  vi.fn(async (_url: string, _init?: { method?: string }) => ({
    ok: true,
    status: 200,
    json: async () => [] as unknown[],
  }));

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

const asCron = (extra: object = {}) => ({
  method: 'GET',
  headers: { authorization: 'Bearer 진짜비밀' },
  ...extra,
});

beforeEach(() => {
  vi.stubEnv('VITE_SUPABASE_URL', 'https://project.supabase.co');
  vi.stubEnv('SUPABASE_SECRET_KEY', 'sb_secret_값');
  vi.stubEnv('CRON_SECRET', '진짜비밀');
  vi.stubGlobal('console', { ...console, error: vi.fn(), log: vi.fn() });
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('크론 청소', () => {
  it('비밀이 맞으면 쓸고 결과를 알려준다', async () => {
    vi.stubGlobal('fetch', world());

    const sent = await call(asCron());

    expect(sent.status).toBe(200);
    expect(sent.payload).toMatchObject({ removed: 0 });
  });

  it('비밀이 틀리면 아무것도 안 한다', async () => {
    const fetchMock = world();
    vi.stubGlobal('fetch', fetchMock);

    const sent = await call(asCron({ headers: { authorization: 'Bearer 아무거나' } }));

    expect(sent.status).toBe(401);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('비밀을 안 보내도 아무것도 안 한다', async () => {
    const fetchMock = world();
    vi.stubGlobal('fetch', fetchMock);

    const sent = await call({ method: 'GET' });

    expect(sent.status).toBe(401);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('비밀이 설정돼 있지 않으면 아무도 통과시키지 않는다', async () => {
    /*
     * 열어두는 쪽으로 기울면 환경변수를 빠뜨린 날이 곧 아무나 삭제를
     * 돌릴 수 있는 날이 됩니다.
     */
    vi.stubEnv('CRON_SECRET', '');
    const fetchMock = world();
    vi.stubGlobal('fetch', fetchMock);

    const sent = await call(asCron());

    expect(sent.status).toBe(503);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('다른 방식으로는 부를 수 없다', async () => {
    const fetchMock = world();
    vi.stubGlobal('fetch', fetchMock);

    const sent = await call(asCron({ method: 'POST' }));

    expect(sent.status).toBe(405);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('후기가 한도만큼 돌아오면 한 장도 안 지운다', async () => {
    // 못 본 행이 가리키는 사진을 "아무도 안 쓴다"로 읽으면 멀쩡한 후기의
    // 사진이 사라집니다.
    const full = Array.from({ length: 1000 }, () => ({ photos: [] }));
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => ({
        ok: true,
        status: 200,
        json: async () => (url.includes('/rest/v1/place_reviews') ? full : []),
      })),
    );

    const sent = await call(asCron());

    expect(sent.payload).toMatchObject({ removed: 0, message: '건너뛰었어요.' });
  });
});

describe('보관 기간', () => {
  /** DELETE로 나간 주소만 모읍니다. */
  const deletes = (calls: [string, ({ method?: string } | undefined)?][]) =>
    calls.filter(([, init]) => init?.method === 'DELETE').map(([url]) => url);

  it('90일 지난 제출을 세 테이블에서 지운다', async () => {
    const fetchMock = world();
    vi.stubGlobal('fetch', fetchMock);

    await call(asCron());

    const sent = deletes(fetchMock.mock.calls);
    expect(sent.some((url) => url.includes('/rest/v1/places?'))).toBe(true);
    expect(sent.some((url) => url.includes('/rest/v1/place_reviews?'))).toBe(true);
    expect(sent.some((url) => url.includes('/rest/v1/place_edits?'))).toBe(true);

    // 승인된 것은 지도에 있는 동안 남습니다.
    for (const url of sent) {
      expect(url).toContain('status=neq.approved');
      expect(url).toContain('created_at=lt.');
    }
  });

  it('행을 먼저 지우고 사진을 쓴다', async () => {
    // 지운 후기의 사진은 그 순간 고아가 되어 같은 실행에서 함께 사라집니다.
    const fetchMock = world();
    vi.stubGlobal('fetch', fetchMock);

    await call(asCron());

    const order = fetchMock.mock.calls.map((c) => String(c[0]));
    expect(order.findIndex((url) => url.includes('/rest/v1/places?'))).toBeLessThan(
      order.findIndex((url) => url.includes('/storage/v1/object/list/')),
    );
  });

  it('보관 기간 삭제가 막히면 성공으로 보고하지 않는다', async () => {
    // 사진 쪽이 멀쩡해도 대외로 한 약속이 그날 안 지켜진 것입니다.
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: { method?: string }) =>
        init?.method === 'DELETE' && url.includes('/rest/v1/')
          ? { ok: false, status: 403, json: async () => ({}) }
          : { ok: true, status: 200, json: async () => [] },
      ),
    );

    const sent = await call(asCron());

    expect(sent.status).toBe(502);
  });
});

describe('스냅샷', () => {
  const SNAP = '/storage/v1/object/backups/';

  it('지우기 전에 찍는다', async () => {
    /*
     * 지우고 나서 찍으면 방금 지운 것이 사본에 없습니다. 백업이 있는데
     * 정작 잃은 것만 안 담긴 상태가 되고, 그건 백업이 아닙니다.
     */
    const fetchMock = world();
    vi.stubGlobal('fetch', fetchMock);

    await call(asCron());

    const calls = fetchMock.mock.calls;
    const snapshotAt = calls.findIndex(([url]) => String(url).includes(SNAP));
    const firstDeleteAt = calls.findIndex(([, init]) => init?.method === 'DELETE');

    expect(snapshotAt).toBeGreaterThanOrEqual(0);
    expect(snapshotAt).toBeLessThan(firstDeleteAt);
  });

  it('요일 이름으로 쓰고 결과에 알린다', async () => {
    vi.stubGlobal('fetch', world());

    const sent = await call(asCron());

    expect(String(sent.payload?.snapshot)).toMatch(/^(mon|tue|wed|thu|fri|sat|sun)\.json$/);
  });

  it('못 찍으면 성공으로 보고하지 않는다', async () => {
    // 스냅샷을 못 찍은 날이 곧 되돌릴 수 없는 날입니다.
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) =>
        url.includes(SNAP)
          ? { ok: false, status: 404, json: async () => ({}) }
          : { ok: true, status: 200, json: async () => [] },
      ),
    );

    const sent = await call(asCron());

    expect(sent.status).toBe(502);
    expect(sent.payload?.snapshot).toBe('실패');
  });
});
