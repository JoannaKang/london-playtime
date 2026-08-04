import { checkAdmin, readAdminConfig, type AdminConfig } from './_adminAuth';

const config: AdminConfig = {
  url: 'https://project.supabase.co',
  publishableKey: 'sb_publishable_값',
  adminEmail: 'owner@example.com',
};

/** Supabase가 토큰을 확인해준 상황을 흉내냅니다. */
const identifies = (email: string) =>
  vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ email }) }));

const rejects = () => vi.fn(async () => ({ ok: false, status: 401, json: async () => ({}) }));

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('readAdminConfig', () => {
  it('셋이 다 있어야 설정으로 본다', () => {
    const config = readAdminConfig({
      VITE_SUPABASE_URL: 'https://project.supabase.co/',
      VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_값',
      ADMIN_EMAIL: ' owner@example.com ',
    });

    expect(config).toEqual({
      url: 'https://project.supabase.co',
      publishableKey: 'sb_publishable_값',
      adminEmail: 'owner@example.com',
    });
  });

  it('관리자 이메일이 없으면 설정이 없는 것으로 본다', () => {
    // 이 값이 비면 아무나 통과하거나 아무도 못 들어옵니다. 둘 다 나쁩니다.
    expect(
      readAdminConfig({
        VITE_SUPABASE_URL: 'https://project.supabase.co',
        VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_값',
      }),
    ).toBeNull();
  });

  it('VITE_가 붙은 관리자 이메일은 읽지 않는다', () => {
    // 붙이면 빌드 결과물에 들어가 누가 관리자인지 알려주게 됩니다.
    expect(
      readAdminConfig({
        VITE_SUPABASE_URL: 'https://project.supabase.co',
        VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_값',
        VITE_ADMIN_EMAIL: 'owner@example.com',
      }),
    ).toBeNull();
  });
});

describe('checkAdmin', () => {
  it('관리자 토큰이면 통과시킨다', async () => {
    vi.stubGlobal('fetch', identifies('owner@example.com'));

    await expect(checkAdmin(config, 'Bearer 진짜토큰')).resolves.toEqual({
      ok: true,
      email: 'owner@example.com',
    });
  });

  it('토큰이 진짜인지 우리가 판단하지 않는다', async () => {
    const fetchMock = identifies('owner@example.com');
    vi.stubGlobal('fetch', fetchMock);

    await checkAdmin(config, 'Bearer 진짜토큰');

    // 서명을 직접 검증하면 만료·차단·삭제된 계정을 알 방법이 없습니다.
    const [url, options] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://project.supabase.co/auth/v1/user');
    expect((options.headers as Record<string, string>).authorization).toBe('Bearer 진짜토큰');
  });

  it('로그인했어도 관리자가 아니면 막는다', async () => {
    vi.stubGlobal('fetch', identifies('someone@example.com'));

    // 토큰만 보고 통과시키면 누구나 가입해서 관리자가 됩니다.
    await expect(checkAdmin(config, 'Bearer 진짜토큰')).resolves.toMatchObject({
      ok: false,
      status: 403,
    });
  });

  it('대소문자만 다른 이메일은 같은 사람으로 본다', async () => {
    vi.stubGlobal('fetch', identifies('Owner@Example.com'));

    await expect(checkAdmin(config, 'Bearer 진짜토큰')).resolves.toMatchObject({ ok: true });
  });

  it('토큰이 가짜면 막는다', async () => {
    vi.stubGlobal('fetch', rejects());

    await expect(checkAdmin(config, 'Bearer 가짜토큰')).resolves.toMatchObject({
      ok: false,
      status: 401,
    });
  });

  it('헤더가 없으면 부르지도 않는다', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    const result = await checkAdmin(config, undefined);

    expect(fetchMock).not.toHaveBeenCalled();
    expect(result).toMatchObject({ ok: false, status: 401 });
  });

  it('Bearer가 아닌 헤더는 받지 않는다', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    await expect(checkAdmin(config, 'Basic 어쩌고')).resolves.toMatchObject({ ok: false });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('실패 사유를 구분해서 알려주지 않는다', async () => {
    vi.stubGlobal('fetch', identifies('someone@example.com'));
    const notAdmin = await checkAdmin(config, 'Bearer 진짜토큰');

    vi.stubGlobal('fetch', rejects());
    const badToken = await checkAdmin(config, 'Bearer 가짜토큰');

    // "만료됨"과 "관리자가 아님"을 구분해 주면, 이메일을 하나씩 넣어보며
    // 누가 관리자인지 찾아낼 수 있습니다.
    expect(notAdmin).toMatchObject({ message: '권한이 없어요.' });
    expect(badToken).toMatchObject({ message: '권한이 없어요.' });
  });

  it('확인하러 갔다가 끊기면 우리 잘못이라고 답한다', async () => {
    vi.stubGlobal('fetch', async () => {
      throw new Error('ECONNRESET');
    });

    // 로그인 화면으로 돌려보내면, 다시 로그인해도 같은 일이 반복됩니다.
    await expect(checkAdmin(config, 'Bearer 진짜토큰')).resolves.toMatchObject({
      ok: false,
      status: 503,
    });
  });
});
