import { createAdminApi } from './adminApi';

const config = { url: 'https://project.supabase.co', publishableKey: 'sb_publishable_값' };
const session = { accessToken: '접근-토큰', refreshToken: '갱신-토큰', email: 'owner@example.com' };

/**
 * 서버가 실제로 보내는 모양입니다.
 *
 * 처음에는 여기에 데이터베이스 행(snake_case)을 적어뒀습니다. 그래서 이
 * 계층이 한 번 더 변환하는 코드가 테스트를 통과했고, 배포에서는 그 변환이
 * 찾는 칸을 못 찾아 모든 행을 버렸습니다. 화면에는 "지금 볼 게 없어요"만
 * 떴습니다.
 *
 * 픽스처는 상대가 실제로 보내는 것이어야 합니다. 지어낸 모양으로 적으면
 * 그 순간 테스트는 틀린 계약을 지키게 됩니다.
 */
const row = {
  id: '37eb2ee8',
  schemaVersion: 1,
  name: 'Scenery',
  address: '171 Union St, London SE1 0LN, UK',
  location: { lat: 51.50366, lng: -0.0993 },
  categorySlug: 'cafe',
  summary: '스페셜티커피 종류가 다양해요.',
  attributes: {},
  tags: [],
  photos: [],
  status: 'pending',
  createdAt: '2026-08-04T07:31:10.261125+00:00',
  updatedAt: '2026-08-04T07:31:10.261125+00:00',
};

const json = (status: number, body: unknown) => ({
  ok: status >= 200 && status < 300,
  status,
  json: async () => body,
});

const setup = (fetchMock: unknown) => {
  vi.stubGlobal('fetch', fetchMock);
  const onSession = vi.fn();
  return { api: createAdminApi({ config, session, onSession }), onSession };
};

/** 우리 서버 함수만 답하는 세상. */
const server = (...responses: unknown[]) => {
  const queue = [...responses];
  return vi.fn(async () => queue.shift() ?? json(200, {}));
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('fetchQueue', () => {
  it('목록을 화면이 쓰는 모양으로 돌려준다', async () => {
    const { api } = setup(server(json(200, { places: [row] })));

    const result = await api.fetchQueue('pending');

    expect(result).toMatchObject({ ok: true });
    expect(result.ok && result.value[0]).toMatchObject({ id: '37eb2ee8', categorySlug: 'cafe' });
  });

  it('토큰을 붙여 보낸다', async () => {
    const fetchMock = server(json(200, { places: [] }));
    const { api } = setup(fetchMock);

    await api.fetchQueue('pending');

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/admin/queue?status=pending');
    expect((init.headers as Record<string, string>).authorization).toBe('Bearer 접근-토큰');
  });

  it('처리한 줄도 볼 수 있다', async () => {
    const fetchMock = server(json(200, { places: [] }));
    const { api } = setup(fetchMock);

    await api.fetchQueue('reviewed');

    expect((fetchMock.mock.calls[0] as unknown as [string])[0]).toContain('status=reviewed');
  });
});

describe('토큰이 만료되면', () => {
  it('갱신하고 한 번 더 부른다', async () => {
    // 첫 요청 401 → 갱신 성공 → 다시 요청 200
    const fetchMock = vi.fn(async (url: string) => {
      if (url.includes('/auth/v1/token')) {
        return json(200, {
          access_token: '새-접근-토큰',
          refresh_token: '새-갱신-토큰',
          user: { email: 'owner@example.com' },
        });
      }
      return fetchMock.mock.calls.filter(([target]) => !String(target).includes('/auth/')).length ===
        1
        ? json(401, { message: '권한이 없어요.' })
        : json(200, { places: [row] });
    });
    const { api, onSession } = setup(fetchMock);

    const result = await api.fetchQueue('pending');

    // 한 시간마다 로그인 화면으로 보내면 아무도 쓰지 않습니다.
    expect(result).toMatchObject({ ok: true });
    expect(onSession).toHaveBeenCalledWith(expect.objectContaining({ accessToken: '새-접근-토큰' }));
  });

  it('갱신한 토큰으로 다시 보낸다', async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (url.includes('/auth/v1/token')) {
        return json(200, { access_token: '새-접근-토큰', refresh_token: '새-갱신-토큰' });
      }
      const calls = fetchMock.mock.calls.filter(([t]) => !String(t).includes('/auth/')).length;
      return calls === 1 ? json(401, {}) : json(200, { places: [] });
    });
    const { api } = setup(fetchMock);

    await api.fetchQueue('pending');

    const retried = fetchMock.mock.calls.at(-1) as unknown as [string, RequestInit];
    expect((retried[1].headers as Record<string, string>).authorization).toBe('Bearer 새-접근-토큰');
  });

  it('갱신도 안 되면 다시 로그인하라고 한다', async () => {
    const fetchMock = vi.fn(async (url: string) =>
      url.includes('/auth/v1/token') ? json(400, {}) : json(401, {}),
    );
    const { api } = setup(fetchMock);

    await expect(api.fetchQueue('pending')).resolves.toMatchObject({
      ok: false,
      expired: true,
      message: '다시 로그인해 주세요.',
    });
  });

  it('갱신한 토큰으로도 막히면 더 시도하지 않는다', async () => {
    const fetchMock = vi.fn(async (url: string) =>
      url.includes('/auth/v1/token')
        ? json(200, { access_token: '새-접근', refresh_token: '새-갱신' })
        : json(401, {}),
    );
    const { api } = setup(fetchMock);

    const result = await api.fetchQueue('pending');

    // 갱신으로 풀릴 문제가 아닙니다. 계속 시도해봐야 서버만 두드립니다.
    expect(result).toMatchObject({ ok: false, expired: true });
    const attempts = fetchMock.mock.calls.filter(([url]) => String(url).startsWith('/api/'));
    expect(attempts).toHaveLength(2);
  });

  it('관리자가 아니면 갱신해도 소용없으므로 그대로 알린다', async () => {
    const { api } = setup(server(json(403, { message: '권한이 없어요.' })));

    await expect(api.fetchQueue('pending')).resolves.toMatchObject({ ok: false, expired: true });
  });
});

describe('decide', () => {
  it('내가 본 상태를 함께 보낸다', async () => {
    const fetchMock = server(json(200, { message: '처리했어요.' }));
    const { api } = setup(fetchMock);

    await api.decide({ id: '37eb2ee8', from: 'pending', decision: 'reject', reason: 'spam' });

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/admin/decide');
    expect(JSON.parse(init.body as string)).toEqual({
      id: '37eb2ee8',
      from: 'pending',
      decision: 'reject',
      reason: 'spam',
    });
  });

  it('이미 처리된 건이면 서버 문구를 그대로 전한다', async () => {
    const { api } = setup(server(json(409, { message: '이 건은 이미 처리했어요.' })));

    // 우리가 다시 지어내면 서버가 아는 것보다 부정확해집니다.
    await expect(
      api.decide({ id: '37eb2ee8', from: 'pending', decision: 'approve' }),
    ).resolves.toMatchObject({ ok: false, message: '이 건은 이미 처리했어요.' });
  });

  it('연결이 끊긴 것을 로그인 만료로 다루지 않는다', async () => {
    const { api } = setup(async () => {
      throw new Error('offline');
    });

    const result = await api.decide({ id: '37eb2ee8', from: 'pending', decision: 'approve' });

    // 지하철에서 잠깐 끊겼다고 로그인 화면으로 보내면, 다시 로그인해도
    // 같은 일이 반복됩니다.
    expect(result).toMatchObject({ ok: false });
    expect(result).not.toHaveProperty('expired');
  });

  it('우리 서버가 만든 응답이 아니면 우리 문구로 답한다', async () => {
    const { api } = setup(
      server({
        ok: false,
        status: 502,
        json: async () => {
          throw new Error('JSON이 아닙니다');
        },
      }),
    );

    await expect(
      api.decide({ id: '37eb2ee8', from: 'pending', decision: 'approve' }),
    ).resolves.toMatchObject({ ok: false, message: expect.stringContaining('문제가 생겼어요') });
  });
});
