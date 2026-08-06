import {
  insertApprovedPlace,
  insertPlace,
  readSupabaseConfig,
  selectPlaces,
  updatePlace,
  type PlaceRow,
} from './_supabase';

const config = { url: 'https://project.supabase.co', secretKey: 'secret' };

const row: PlaceRow = {
  name: 'Dishoom Covent Garden',
  address: '12 Upper St Martins Lane, London WC2H 9FB',
  lat: 51.5128,
  lng: -0.1274,
  category_slug: 'restaurant',
  summary: '유모차 끌고 들어가도 눈치 안 줘요.',
  links: [],
  attributes: { highChair: true },
};

const ok = () => ({ ok: true, status: 201 }) as Response;

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('readSupabaseConfig', () => {
  it('주소는 공개 값을 그대로 쓴다', () => {
    // 서버용으로 같은 값을 하나 더 두게 하면 언젠가 둘이 어긋납니다.
    const config = readSupabaseConfig({
      VITE_SUPABASE_URL: 'https://project.supabase.co',
      SUPABASE_SECRET_KEY: 'secret',
    });

    expect(config).toEqual({ url: 'https://project.supabase.co', secretKey: 'secret' });
  });

  it('끝의 빗금을 떼어 두 번 붙지 않게 한다', () => {
    const config = readSupabaseConfig({
      VITE_SUPABASE_URL: 'https://project.supabase.co/',
      SUPABASE_SECRET_KEY: 'secret',
    });

    expect(config?.url).toBe('https://project.supabase.co');
  });

  it('비밀 키가 없으면 설정이 없는 것으로 본다', () => {
    // 키 없이 요청을 보내면 Supabase가 거절하는데, 그 실패는 원인을
    // 알아보기 어렵습니다. 부르기 전에 멈춥니다.
    expect(readSupabaseConfig({ VITE_SUPABASE_URL: 'https://project.supabase.co' })).toBeNull();
  });

  it('VITE_가 붙은 비밀 키는 읽지 않는다', () => {
    // 그 접두사가 붙은 값은 브라우저 번들에 그대로 들어갑니다. 실수로
    // 그렇게 설정했더라도 이 코드가 받아주면 안 됩니다.
    const env = {
      VITE_SUPABASE_URL: 'https://project.supabase.co',
      VITE_SUPABASE_SECRET_KEY: 'secret',
    };

    expect(readSupabaseConfig(env)).toBeNull();
  });
});

describe('insertApprovedPlace', () => {
  it('승인된 상태와 판정 시각을 함께 넣는다', async () => {
    const fetchMock = vi.fn(async () => ok());
    vi.stubGlobal('fetch', fetchMock);

    await insertApprovedPlace(config, row, '2026-08-06T09:00:00.000Z');

    const body = JSON.parse(
      (fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body as string,
    );
    expect(body.status).toBe('approved');
    // 시각이 없으면 "처리한 것" 목록에서 사라진 채 지도에만 있는 장소가
    // 됩니다. 관리자 화면에서 되돌릴 방법이 없어집니다.
    expect(body.reviewed_at).toBe('2026-08-06T09:00:00.000Z');
    expect(body.name).toBe('Dishoom Covent Garden');
  });

  it('실패를 던지지 않고 결과로 돌려준다', async () => {
    vi.stubGlobal('fetch', async () => ({
      ok: false,
      status: 401,
      json: async () => ({ message: 'invalid api key' }),
    }));

    expect(await insertApprovedPlace(config, row, '2026-08-06T09:00:00.000Z')).toEqual({
      ok: false,
      detail: '401: invalid api key',
    });
  });
});

describe('insertPlace', () => {
  it('비밀 키로 인증한다', async () => {
    const fetchMock = vi.fn(async () => ok());
    vi.stubGlobal('fetch', fetchMock);

    await insertPlace(config, row);

    const [url, options] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    const headers = options.headers as Record<string, string>;
    expect(url).toBe('https://project.supabase.co/rest/v1/places');
    expect(headers.apikey).toBe('secret');
    expect(headers.authorization).toBe('Bearer secret');
  });

  it('status와 id를 보내지 않는다', async () => {
    const fetchMock = vi.fn(async () => ok());
    vi.stubGlobal('fetch', fetchMock);

    await insertPlace(config, row);

    // 컬럼 기본값이 pending입니다. 보내지 않는 것이 가장 강한 보장입니다 —
    // 서버 코드가 실수해도 승인된 상태로 들어갈 방법이 없습니다.
    const body = JSON.parse(
      (fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body as string,
    );
    expect(body).not.toHaveProperty('status');
    expect(body).not.toHaveProperty('id');
    expect(body).not.toHaveProperty('created_at');
    expect(body.name).toBe('Dishoom Covent Garden');
  });

  it('넣은 행을 돌려받지 않는다', async () => {
    const fetchMock = vi.fn(async () => ok());
    vi.stubGlobal('fetch', fetchMock);

    await insertPlace(config, row);

    const [, options] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect((options.headers as Record<string, string>).prefer).toBe('return=minimal');
  });

  it('거절당하면 이유를 남긴다', async () => {
    vi.stubGlobal('fetch', async () => ({
      ok: false,
      status: 401,
      json: async () => ({ message: 'invalid api key' }),
    }));

    const result = await insertPlace(config, row);

    expect(result).toEqual({ ok: false, detail: '401: invalid api key' });
  });

  it('이유를 못 읽어도 상태 코드는 남긴다', async () => {
    vi.stubGlobal('fetch', async () => ({
      ok: false,
      status: 502,
      json: async () => {
        throw new Error('JSON이 아닙니다');
      },
    }));

    expect(await insertPlace(config, row)).toEqual({ ok: false, detail: 'HTTP 502' });
  });

  it('연결이 끊겨도 던지지 않고 결과로 돌려준다', async () => {
    vi.stubGlobal('fetch', async () => {
      throw new Error('ECONNRESET');
    });

    // 부르는 쪽이 매번 try를 두르지 않아도 되게 합니다.
    expect(await insertPlace(config, row)).toMatchObject({ ok: false });
  });
});

describe('selectPlaces', () => {
  it('비밀 키로 조회한다', async () => {
    const fetchMock = vi.fn(async () => ({ ok: true, status: 200, json: async () => [] }));
    vi.stubGlobal('fetch', fetchMock);

    await selectPlaces(config, 'status=eq.pending&order=created_at.asc');

    const [url, options] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(
      'https://project.supabase.co/rest/v1/places?status=eq.pending&order=created_at.asc',
    );
    expect((options.headers as Record<string, string>).apikey).toBe('secret');
  });

  it('받은 행을 그대로 돌려준다', async () => {
    vi.stubGlobal('fetch', async () => ({
      ok: true,
      status: 200,
      json: async () => [{ id: 'a' }],
    }));

    // 모양을 다듬는 것은 toPlaceRecords의 일입니다. 여기서 또 하면
    // 같은 판단이 두 군데에 생깁니다.
    expect(await selectPlaces(config, '')).toEqual({ ok: true, rows: [{ id: 'a' }] });
  });

  it('거절당하면 이유를 남긴다', async () => {
    vi.stubGlobal('fetch', async () => ({
      ok: false,
      status: 403,
      json: async () => ({ message: 'permission denied for table places' }),
    }));

    expect(await selectPlaces(config, '')).toMatchObject({
      ok: false,
      detail: expect.stringContaining('permission denied'),
    });
  });

  it('연결이 끊겨도 던지지 않는다', async () => {
    vi.stubGlobal('fetch', async () => {
      throw new Error('ECONNRESET');
    });

    expect(await selectPlaces(config, '')).toMatchObject({ ok: false });
  });
});

describe('updatePlace', () => {
  const changing = (rows: unknown[]) =>
    vi.fn(async () => ({ ok: true, status: 200, json: async () => rows }));

  it('id와 지금 상태를 둘 다 조건으로 건다', async () => {
    const fetchMock = changing([{ id: 'a' }]);
    vi.stubGlobal('fetch', fetchMock);

    await updatePlace(config, 'a', 'pending', { status: 'approved' });

    // 조건 없이 바꾸면 낡은 화면이 지나간 판정을 되살립니다.
    const [url, options] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toContain('id=eq.a');
    expect(url).toContain('status=eq.pending');
    expect(options.method).toBe('PATCH');
  });

  it('바꾼 행 수를 알려준다', async () => {
    vi.stubGlobal('fetch', changing([{ id: 'a' }]));

    expect(await updatePlace(config, 'a', 'pending', {})).toEqual({ ok: true, changed: 1 });
  });

  it('조건에 맞는 행이 없으면 0을 알려준다', async () => {
    vi.stubGlobal('fetch', changing([]));

    // 실패가 아닙니다. "네가 본 상태가 아니다"라는 답입니다.
    expect(await updatePlace(config, 'a', 'pending', {})).toEqual({ ok: true, changed: 0 });
  });

  it('id에 이상한 값이 와도 조회 문자열이 깨지지 않는다', async () => {
    const fetchMock = changing([]);
    vi.stubGlobal('fetch', fetchMock);

    await updatePlace(config, 'a&status=eq.approved', 'pending', {});

    // 감싸지 않으면 조건을 덧붙여 다른 행을 건드릴 수 있습니다.
    const [url] = fetchMock.mock.calls[0] as unknown as [string];
    expect(url).toContain('id=eq.a%26status%3Deq.approved');
    expect(url).toContain('status=eq.pending');
  });

  it('거절당하면 이유를 남긴다', async () => {
    vi.stubGlobal('fetch', async () => ({
      ok: false,
      status: 403,
      json: async () => ({ message: 'permission denied for table places' }),
    }));

    expect(await updatePlace(config, 'a', 'pending', {})).toMatchObject({ ok: false });
  });

  it('연결이 끊겨도 던지지 않는다', async () => {
    vi.stubGlobal('fetch', async () => {
      throw new Error('ECONNRESET');
    });

    expect(await updatePlace(config, 'a', 'pending', {})).toMatchObject({ ok: false });
  });
});
