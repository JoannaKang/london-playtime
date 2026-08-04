import handler from './diagnose';

/**
 * 진단 함수가 지켜야 하는 것은 둘입니다.
 * 아무것도 흘리지 않는 것, 그리고 아무것도 남기지 않는 것.
 *
 * 이 주소는 누구나 열 수 있습니다. 폰에서 콘솔을 볼 수 없어 화면으로
 * 받아야 하는데, 그 편의가 키를 흘리거나 쓰레기 행을 만드는 값으로 오면
 * 안 됩니다.
 */

const call = async () => {
  let payload: unknown;
  const response = {
    status() {
      return response;
    },
    json(body: unknown) {
      payload = body;
    },
  };
  await handler(null, response);
  return payload as Record<string, unknown>;
};

beforeEach(() => {
  vi.stubEnv('VITE_SUPABASE_URL', 'https://project.supabase.co');
  // 거절당하는 것이 정상입니다. 이 진단은 거절 사유를 보려고 부릅니다.
  vi.stubGlobal('fetch', async () => ({
    ok: false,
    status: 400,
    text: async () => '{"message":"violates check constraint \\"places_name_check\\""}',
  }));
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('GET /api/diagnose', () => {
  it('키 값을 흘리지 않는다', async () => {
    vi.stubEnv('SUPABASE_SECRET_KEY', 'sb_secret_아주비밀스러운값');

    const payload = await call();

    expect(payload.secretKeyKind).toBe('secret (맞습니다)');
    expect(JSON.stringify(payload)).not.toContain('아주비밀스러운값');
    expect(JSON.stringify(payload)).not.toContain('project.supabase.co');
  });

  it('키를 바꿔 넣은 것을 알아본다', async () => {
    vi.stubEnv('SUPABASE_SECRET_KEY', 'sb_publishable_어쩌고');

    // 공개 키를 여기 넣으면 접근 규칙이 그대로 적용되고, places에는 쓰기
    // 정책이 하나도 없어서 저장이 통째로 막힙니다.
    expect((await call()).secretKeyKind).toMatch(/자리를 바꿔/);
  });

  it('키가 없으면 없다고 답한다', async () => {
    vi.stubEnv('SUPABASE_SECRET_KEY', '');

    expect((await call()).secretKeyKind).toBe('없음');
  });

  it('거절 사유를 그대로 전한다', async () => {
    vi.stubEnv('SUPABASE_SECRET_KEY', 'sb_secret_값');

    // 어느 단계에서 막혔는지가 답을 정합니다. 접근 규칙인지, 권한인지.
    expect((await call()).쓰기_둘다).toContain('check constraint');
  });

  it('헤더 조합을 바꿔가며 재본다', async () => {
    vi.stubEnv('SUPABASE_SECRET_KEY', 'sb_secret_값');

    // 어느 헤더가 역할 해석을 정하는지 알아야 고칠 곳이 정해집니다.
    const payload = await call();
    expect(payload.쓰기_apikey만).toBeDefined();
    expect(payload.쓰기_bearer만).toBeDefined();
    expect(payload.읽기_둘다).toBeDefined();
  });

  it('저장될 수 없는 행으로만 두드린다', async () => {
    const fetchMock = vi.fn(async () => ({
      ok: false,
      status: 400,
      text: async () => '거절',
    }));
    vi.stubGlobal('fetch', fetchMock);
    vi.stubEnv('SUPABASE_SECRET_KEY', 'sb_secret_값');

    await call();

    // 이름이 비어 있으면 테이블의 CHECK 제약에 반드시 걸립니다. 이 주소를
    // 여러 번 열어도 남는 행이 없어야 합니다.
    const writes = (fetchMock.mock.calls as unknown as [string, RequestInit][]).filter(
      ([, options]) => options.method === 'POST',
    );
    expect(writes.length).toBeGreaterThan(0);
    for (const [, options] of writes) {
      expect(JSON.parse(options.body as string).name).toBe('');
    }
  });
});
