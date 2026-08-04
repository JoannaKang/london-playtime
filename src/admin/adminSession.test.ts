import {
  keepSession,
  readAuthConfig,
  readAuthError,
  readSessionFromUrl,
  refreshSession,
  resumeSession,
  sendMagicLink,
  signOut,
  verifyCode,
} from './adminSession';

const config = { url: 'https://project.supabase.co', publishableKey: 'sb_publishable_값' };

const KEY = 'london-playtime.admin-refresh';

const tokens = (overrides: Record<string, unknown> = {}) => ({
  ok: true,
  status: 200,
  json: async () => ({
    access_token: '새-접근-토큰',
    refresh_token: '새-갱신-토큰',
    user: { email: 'owner@example.com' },
    ...overrides,
  }),
});

beforeEach(() => {
  window.localStorage.clear();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('readAuthConfig', () => {
  it('둘 다 있어야 설정으로 본다', () => {
    expect(
      readAuthConfig({
        VITE_SUPABASE_URL: 'https://project.supabase.co/',
        VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_값',
      }),
    ).toEqual(config);

    expect(readAuthConfig({ VITE_SUPABASE_URL: 'https://x.co' })).toBeNull();
  });
});

describe('sendMagicLink', () => {
  it('돌아올 주소를 함께 보낸다', async () => {
    const fetchMock = vi.fn(async () => ({ ok: true, status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    await sendMagicLink(config, 'owner@example.com', 'https://playtime.vercel.app/admin');

    const [url] = fetchMock.mock.calls[0] as unknown as [string];
    expect(url).toContain('redirect_to=https%3A%2F%2Fplaytime.vercel.app%2Fadmin');
  });

  it('이 링크로 계정을 새로 만들지 않는다', async () => {
    const fetchMock = vi.fn(async () => ({ ok: true, status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    await sendMagicLink(config, 'stranger@example.com', 'https://playtime.vercel.app/admin');

    // 관리자 계정은 대시보드에서 한 번 만드는 것으로 끝입니다.
    const [, options] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(JSON.parse(options.body as string).create_user).toBe(false);
  });

  it('너무 자주 누른 경우만 따로 알려준다', async () => {
    vi.stubGlobal('fetch', async () => ({ ok: false, status: 429 }));

    // 이걸 구분 안 하면 안 오는 줄 알고 계속 누릅니다.
    await expect(
      sendMagicLink(config, 'owner@example.com', 'https://x.co/admin'),
    ).resolves.toMatchObject({ ok: false, message: expect.stringContaining('조금 뒤에') });
  });

  it('연결이 끊겨도 던지지 않는다', async () => {
    vi.stubGlobal('fetch', async () => {
      throw new Error('offline');
    });

    await expect(
      sendMagicLink(config, 'owner@example.com', 'https://x.co/admin'),
    ).resolves.toMatchObject({ ok: false });
  });
});

describe('readSessionFromUrl', () => {
  const locationWith = (hash: string) =>
    ({ hash, pathname: '/admin', search: '' }) as unknown as Location;

  it('메일 링크로 돌아왔으면 토큰을 꺼낸다', () => {
    const history = { replaceState: vi.fn() } as unknown as History;

    const session = readSessionFromUrl(
      locationWith('#access_token=접근&refresh_token=갱신&expires_in=3600'),
      history,
    );

    expect(session).toMatchObject({ accessToken: '접근', refreshToken: '갱신' });
  });

  it('읽은 뒤 주소에서 지운다', () => {
    const replaceState = vi.fn();

    readSessionFromUrl(locationWith('#access_token=접근&refresh_token=갱신'), {
      replaceState,
    } as unknown as History);

    // 남겨두면 주소창을 공유할 때 토큰이 그대로 넘어갑니다.
    expect(replaceState).toHaveBeenCalledWith(null, '', '/admin');
  });

  it('토큰이 반쪽만 오면 없는 것으로 본다', () => {
    const history = { replaceState: vi.fn() } as unknown as History;

    expect(readSessionFromUrl(locationWith('#access_token=접근'), history)).toBeNull();
    expect(readSessionFromUrl(locationWith(''), history)).toBeNull();
    expect(readSessionFromUrl(locationWith('#error=access_denied'), history)).toBeNull();
  });
});

describe('resumeSession', () => {
  it('저장해둔 토큰으로 다시 들어간다', async () => {
    window.localStorage.setItem(KEY, '예전-갱신-토큰');
    vi.stubGlobal('fetch', async () => tokens());

    const session = await resumeSession(config);

    expect(session).toMatchObject({ accessToken: '새-접근-토큰', email: 'owner@example.com' });
  });

  it('저장된 것이 없으면 부르지 않는다', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    expect(await resumeSession(config)).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('갱신한 토큰을 다시 저장한다', async () => {
    window.localStorage.setItem(KEY, '예전-갱신-토큰');
    vi.stubGlobal('fetch', async () => tokens());

    await resumeSession(config);

    // 갱신용 토큰은 한 번 쓰면 새것으로 바뀝니다. 안 바꿔 두면 다음에 못 들어옵니다.
    expect(window.localStorage.getItem(KEY)).toBe('새-갱신-토큰');
  });
});

describe('refreshSession', () => {
  it('거절당하면 저장된 토큰을 버린다', async () => {
    window.localStorage.setItem(KEY, '만료된-토큰');
    vi.stubGlobal('fetch', async () => ({ ok: false, status: 400 }));

    expect(await refreshSession(config, '만료된-토큰')).toBeNull();
    // 들고 있어봐야 계속 실패합니다.
    expect(window.localStorage.getItem(KEY)).toBeNull();
  });

  it('연결이 끊긴 경우에는 버리지 않는다', async () => {
    window.localStorage.setItem(KEY, '멀쩡한-토큰');
    vi.stubGlobal('fetch', async () => {
      throw new Error('offline');
    });

    expect(await refreshSession(config, '멀쩡한-토큰')).toBeNull();
    // 지하철에서 잠깐 끊겼다고 로그아웃되면 안 됩니다.
    expect(window.localStorage.getItem(KEY)).toBe('멀쩡한-토큰');
  });

  it('모양이 어긋난 응답은 받지 않는다', async () => {
    vi.stubGlobal('fetch', async () => ({ ok: true, status: 200, json: async () => ({}) }));

    expect(await refreshSession(config, '토큰')).toBeNull();
  });
});

describe('keepSession과 signOut', () => {
  it('갱신용 토큰만 남긴다', () => {
    keepSession({ accessToken: '접근', refreshToken: '갱신', email: '' });

    // 접근 토큰은 메모리에만 둡니다. 한 시간이면 만료되는 값을 남길 이유가 없습니다.
    expect(window.localStorage.getItem(KEY)).toBe('갱신');
    expect(JSON.stringify(window.localStorage)).not.toContain('접근');
  });

  it('로그아웃하면 지운다', () => {
    keepSession({ accessToken: '접근', refreshToken: '갱신', email: '' });
    signOut();

    expect(window.localStorage.getItem(KEY)).toBeNull();
  });
});

describe('readAuthError', () => {
  const locationWith = (hash: string) =>
    ({ hash, pathname: '/admin', search: '' }) as unknown as Location;
  const history = () => ({ replaceState: vi.fn() }) as unknown as History;

  it('만료된 링크임을 알려준다', () => {
    // 이걸 안 읽으면 링크를 눌렀는데 로그인 화면만 다시 뜨고, 왜 안 됐는지
    // 알 방법이 없어서 만료된 링크를 계속 누릅니다.
    const message = readAuthError(
      locationWith('#error=access_denied&error_code=otp_expired&error_description=Email+link'),
      history(),
    );

    expect(message).toMatch(/만료/);
  });

  it('읽은 뒤 주소에서 지운다', () => {
    const replaceState = vi.fn();

    readAuthError(locationWith('#error_code=otp_expired'), {
      replaceState,
    } as unknown as History);

    // 새로고침마다 지난 실패가 다시 뜨면 방금 보낸 링크가 또 실패한 것처럼
    // 보입니다.
    expect(replaceState).toHaveBeenCalledWith(null, '', '/admin');
  });

  it('실패가 아니면 아무 말도 하지 않는다', () => {
    expect(readAuthError(locationWith(''), history())).toBeNull();
    expect(readAuthError(locationWith('#access_token=접근'), history())).toBeNull();
  });
});

describe('verifyCode', () => {
  it('숫자로 들어가면 토큰을 저장한다', async () => {
    vi.stubGlobal('fetch', async () => tokens());

    const session = await verifyCode(config, 'owner@example.com', '123456');

    expect(session).toMatchObject({ accessToken: '새-접근-토큰' });
    expect(window.localStorage.getItem(KEY)).toBe('새-갱신-토큰');
  });

  it('앞뒤 공백을 떼고 보낸다', async () => {
    const fetchMock = vi.fn(async () => tokens());
    vi.stubGlobal('fetch', fetchMock);

    await verifyCode(config, ' owner@example.com ', ' 123456 ');

    // 메일에서 복사하면 공백이 딸려옵니다.
    const [, options] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    const body = JSON.parse(options.body as string);
    expect(body).toMatchObject({ email: 'owner@example.com', token: '123456' });
  });

  it('한 종류가 안 되면 다른 종류로 한 번 더 시도한다', async () => {
    const fetchMock = vi.fn(async () =>
      fetchMock.mock.calls.length === 1 ? { ok: false, status: 403 } : tokens(),
    );
    vi.stubGlobal('fetch', fetchMock);

    // 계정이 이미 있으면 magiclink, 새로 만드는 흐름이면 email로 봅니다.
    // 그 판단을 우리가 정하지 못합니다.
    expect(await verifyCode(config, 'owner@example.com', '123456')).toMatchObject({
      accessToken: '새-접근-토큰',
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('둘 다 안 되면 못 들어간다고 답한다', async () => {
    vi.stubGlobal('fetch', async () => ({ ok: false, status: 403 }));

    expect(await verifyCode(config, 'owner@example.com', '000000')).toBeNull();
  });

  it('연결이 끊기면 더 두드리지 않는다', async () => {
    const fetchMock = vi.fn(async () => {
      throw new Error('offline');
    });
    vi.stubGlobal('fetch', fetchMock);

    expect(await verifyCode(config, 'owner@example.com', '123456')).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
