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

/**
 * 방화벽도 403으로 막습니다.
 *
 * 우리 서버의 "관리자가 아니다"와 상태 번호가 같아서, 본문으로 가릅니다.
 * 방화벽은 우리 코드에 닿기 전에 자르므로 {message}를 담은 JSON일 수가
 * 없습니다.
 */
const blocked = () => ({
  ok: false,
  status: 403,
  json: async () => {
    throw new Error('JSON이 아닙니다');
  },
});

describe('속도 제한에 걸리면', () => {
  it('로그인 만료로 다루지 않는다', async () => {
    const { api } = setup(server(blocked()));

    const result = await api.fetchQueue('pending');

    // 만료로 읽으면 승인 화면을 넘기던 관리자가 예고 없이 로그인 화면으로
    // 튕기고, 다시 로그인해도 같은 일이 반복됩니다.
    expect(result).not.toHaveProperty('expired');
    expect(result).toMatchObject({ ok: false, message: expect.stringContaining('잠시 뒤') });
  });

  it('판정에서도 마찬가지다', async () => {
    const { api } = setup(server(blocked()));

    const result = await api.decide({ id: '37eb2ee8', from: 'pending', decision: 'approve' });

    expect(result).not.toHaveProperty('expired');
    expect(result).toMatchObject({ ok: false, message: expect.stringContaining('잠시 뒤') });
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

/**
 * 서버가 실제로 보내는 후기 모양입니다.
 *
 * 장소 쪽에서 겪은 것과 같은 이유로 camelCase입니다. 데이터베이스 행으로
 * 적어두면 이 계층이 한 번 더 변환하는 코드가 테스트를 통과하고, 배포에서는
 * 찾는 칸을 못 찾아 모든 행을 버립니다.
 */
const reviewRow = {
  id: 'r1',
  placeId: 'london-fields',
  body: '물놀이터는 6월 첫 주부터 열었어요.',
  photos: [{ path: '2026-08/a.jpg' }],
  photoUrls: ['https://project.supabase.co/sign/2026-08/a.jpg?token=t'],
  placeName: 'London Fields Playground',
  status: 'pending',
  createdAt: '2026-08-01T09:00:00.000Z',
};

describe('fetchReviews', () => {
  it('후기 줄을 물어보고 받은 것을 그대로 돌려준다', async () => {
    const fetchMock = server(json(200, { reviews: [reviewRow] }));
    const { api } = setup(fetchMock);

    const result = await api.fetchReviews('pending');

    expect(result).toMatchObject({ ok: true });
    if (result.ok) {
      // 서버가 이미 화면이 쓰는 모양으로 보냅니다. 여기서 다시 변환하면
      // 찾는 칸이 없어서 모든 행을 버립니다.
      expect(result.value[0].placeName).toBe('London Fields Playground');
      expect(result.value[0].photoUrls).toHaveLength(1);
    }

    const [url] = fetchMock.mock.calls[0] as unknown as [string];
    expect(url).toContain('/api/admin/reviews?status=pending');
  });

  it('토큰을 붙여 보낸다', async () => {
    const fetchMock = server(json(200, { reviews: [] }));
    const { api } = setup(fetchMock);

    await api.fetchReviews('pending');

    // 미승인 후기와 대기 사진이 나가는 문입니다. 토큰 없이 부르면 401입니다.
    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    const headers = init.headers as Record<string, string>;
    expect(headers.authorization).toBe('Bearer 접근-토큰');
  });

  it('목록 칸이 없으면 빈 목록으로 본다', async () => {
    const { api } = setup(server(json(200, {})));

    const result = await api.fetchReviews('pending');

    // 화면이 undefined를 훑다 죽는 것보다 "볼 게 없어요"가 낫습니다.
    expect(result).toEqual({ ok: true, value: [] });
  });

  it('권한이 없으면 다시 로그인하라고 알린다', async () => {
    const { api } = setup(server(json(403, { message: '권한이 없어요.' })));

    const result = await api.fetchReviews('pending');

    expect(result).toMatchObject({ ok: false, expired: true });
  });
});

describe('decideReview', () => {
  it('판정을 보낸다', async () => {
    const fetchMock = server(json(200, { message: '처리했어요.' }));
    const { api } = setup(fetchMock);

    const result = await api.decideReview({ id: 'r1', from: 'pending', decision: 'approve' });

    expect(result).toEqual({ ok: true, value: undefined });
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/admin/reviews');
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body as string)).toEqual({
      id: 'r1',
      from: 'pending',
      decision: 'approve',
    });
  });

  it('남길 사진을 함께 보낸다', async () => {
    const fetchMock = server(json(200, {}));
    const { api } = setup(fetchMock);

    await api.decideReview({
      id: 'r1',
      from: 'pending',
      decision: 'approve',
      keepPhotos: ['2026-08/a.jpg'],
    });

    // 빈 배열과 안 보내는 것이 다릅니다. 그 차이가 전선 위에서 살아야
    // "사진만 빼기"가 성립합니다.
    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(JSON.parse(init.body as string).keepPhotos).toEqual(['2026-08/a.jpg']);
  });

  it('이미 처리한 건이면 서버 문구를 그대로 전한다', async () => {
    const { api } = setup(server(json(409, { message: '이 건은 이미 처리했어요.' })));

    const result = await api.decideReview({ id: 'r1', from: 'pending', decision: 'approve' });

    // 우리가 다시 지어내면 서버가 아는 것보다 부정확해집니다.
    expect(result).toEqual({ ok: false, message: '이 건은 이미 처리했어요.' });
  });

  it('연결이 끊기면 다시 시도하라고 한다', async () => {
    const { api } = setup(
      vi.fn(async () => {
        throw new TypeError('Failed to fetch');
      }),
    );

    const result = await api.decideReview({ id: 'r1', from: 'pending', decision: 'approve' });

    expect(result).toMatchObject({ ok: false, message: expect.stringContaining('연결이 끊겼어요') });
  });
});

describe('revise', () => {
  const fix = {
    id: '37eb2ee8',
    name: 'Scenery Cafe',
    address: '171 Union St, London SE1 0LN, UK',
    summary: '스페셜티 커피 종류가 다양하고 테이블 간격이 넓어요.',
    lat: 51.50366,
    lng: -0.0993,
  };

  it('고친 값만 보낸다', async () => {
    const fetchMock = server(json(200, { message: '고쳤어요.' }));
    const { api } = setup(fetchMock);

    await api.revise(fix);

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/admin/revise');
    // 판정과 섞이지 않습니다. 여기로 승인이 새면 "고쳤으니 맞겠지"로
    // 넘어가는 길이 생깁니다.
    expect(JSON.parse(init.body as string)).toEqual(fix);
  });

  it('검사에 걸린 이유를 그대로 전한다', async () => {
    // 여기 오는 400은 등록 폼과 같은 검사에 걸린 것이라 이미 사용자에게
    // 할 말로 쓰여 있습니다. 우리 문구로 덮으면 무엇을 고쳐야 하는지가
    // 사라집니다.
    const { api } = setup(server(json(400, { message: '장소 이름이 필요해요.' })));

    await expect(api.revise({ ...fix, name: '' })).resolves.toMatchObject({
      ok: false,
      message: '장소 이름이 필요해요.',
    });
  });

  it('그새 판정이 끝났으면 서버 문구를 그대로 전한다', async () => {
    const { api } = setup(server(json(409, { message: '이 건은 이미 처리했어요.' })));

    await expect(api.revise(fix)).resolves.toMatchObject({
      ok: false,
      message: '이 건은 이미 처리했어요.',
    });
  });

  it('속도 제한을 로그인 만료로 다루지 않는다', async () => {
    // 방화벽이 자른 403입니다. 만료로 읽으면 빠르게 훑던 관리자가 예고
    // 없이 로그인 화면으로 튕깁니다.
    const { api } = setup(
      server({
        ok: false,
        status: 403,
        json: async () => {
          throw new Error('JSON이 아닙니다');
        },
      }),
    );

    const result = await api.revise(fix);

    expect(result).toMatchObject({ ok: false, message: expect.stringContaining('잠시 뒤') });
    expect(result).not.toHaveProperty('expired');
  });
});
