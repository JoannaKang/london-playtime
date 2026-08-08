import {
  insertApprovedPlace,
  deleteExpiredRows,
  insertPlace,
  putObject,
  readSupabaseConfig,
  removePhotos,
  listPendingPhotos,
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

/**
 * 저장소 목록은 한 층씩만 보여줍니다.
 *
 * 요청 본문의 prefix로 어느 층을 묻는지가 정해지므로, 흉내도 그것으로
 * 갈라 답합니다. 층을 무시하고 늘 같은 것을 돌려주면 두 번 도는 코드가
 * 한 번만 돌아도 테스트가 통과합니다.
 */
const storage = (pages: Record<string, unknown[]>) =>
  vi.fn(async (_url: string, init: { body: string }) => {
    const { prefix, offset } = JSON.parse(init.body) as { prefix: string; offset: number };
    const all = pages[prefix] ?? [];
    return { ok: true, status: 200, json: async () => all.slice(offset, offset + 1000) };
  });

const file = (name: string) => ({ name, id: `id-${name}`, created_at: '2026-08-01T00:00:00Z' });
const folder = (name: string) => ({ name, id: null });

describe('listPendingPhotos', () => {
  it('폴더를 열어 전체 경로로 조립한다', async () => {
    vi.stubGlobal(
      'fetch',
      storage({ '': [folder('2026-07'), folder('2026-08')], '2026-07': [file('a.jpg')], '2026-08': [file('b.jpg')] }),
    );

    const result = await listPendingPhotos(config, 'place-photos-pending');

    expect(result).toMatchObject({
      ok: true,
      objects: [{ path: '2026-07/a.jpg' }, { path: '2026-08/b.jpg' }],
    });
  });

  it('폴더 자리를 파일로 세지 않는다', async () => {
    // 폴더는 실제 행이 아니라 id가 없습니다. 파일로 세면 지울 목록에
    // 폴더 이름이 섞여 들어갑니다.
    vi.stubGlobal('fetch', storage({ '': [folder('2026-08')], '2026-08': [] }));

    await expect(listPendingPhotos(config, 'b')).resolves.toMatchObject({ ok: true, objects: [] });
  });

  it('뿌리에 놓인 파일도 담는다', async () => {
    // 우리가 만드는 모양은 아니지만, 안 담으면 그런 파일은 영영 안 지워집니다.
    vi.stubGlobal('fetch', storage({ '': [file('떠돌이.jpg')] }));

    await expect(listPendingPhotos(config, 'b')).resolves.toMatchObject({
      objects: [{ path: '떠돌이.jpg' }],
    });
  });

  it('한 쪽을 다 채우면 다음 쪽을 더 가져온다', async () => {
    const many = Array.from({ length: 1500 }, (_, i) => file(`${i}.jpg`));
    vi.stubGlobal('fetch', storage({ '': [folder('2026-08')], '2026-08': many }));

    const result = await listPendingPhotos(config, 'b');

    // 첫 쪽만 보고 멈추면 오래된 꼬리가 영영 안 지워집니다.
    expect(result.ok && result.objects).toHaveLength(1500);
  });

  it('저장소가 거절하면 사유를 남긴다', async () => {
    vi.stubGlobal('fetch', async () => ({ ok: false, status: 404, json: async () => ({}) }));

    await expect(listPendingPhotos(config, 'b')).resolves.toMatchObject({ ok: false });
  });
});

describe('removePhotos', () => {
  it('보낸 경로를 지우고 지워진 수를 돌려준다', async () => {
    const fetchMock = vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => [{ name: 'a.jpg' }, { name: 'b.jpg' }],
    }));
    vi.stubGlobal('fetch', fetchMock);

    const result = await removePhotos(config, 'place-photos-pending', ['a.jpg', 'b.jpg']);

    expect(result).toEqual({ ok: true, removed: 2 });
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, { method: string; body: string }];
    expect(url).toBe('https://project.supabase.co/storage/v1/object/place-photos-pending');
    expect(init.method).toBe('DELETE');
    expect(JSON.parse(init.body)).toEqual({ prefixes: ['a.jpg', 'b.jpg'] });
  });

  it('지울 것이 없으면 아예 부르지 않는다', async () => {
    // 저장소가 "아무것도 안 지정한 삭제"를 어떻게 읽는지에 안전을 맡기지
    // 않습니다.
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    await expect(removePhotos(config, 'b', [])).resolves.toEqual({ ok: true, removed: 0 });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('거절당하면 사유를 남긴다', async () => {
    vi.stubGlobal('fetch', async () => ({ ok: false, status: 403, json: async () => ({}) }));

    await expect(removePhotos(config, 'b', ['a.jpg'])).resolves.toMatchObject({ ok: false });
  });
});

describe('deleteExpiredRows', () => {
  const query = 'status=neq.approved&created_at=lt.2026-05-10T12%3A00%3A00.000Z';

  it('조건을 실어 보내고 지워진 줄을 센다', async () => {
    const fetchMock = vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => [{ id: 'a' }, { id: 'b' }],
    }));
    vi.stubGlobal('fetch', fetchMock);

    const result = await deleteExpiredRows(config, 'places', query);

    expect(result).toEqual({ ok: true, removed: 2 });
    const [url] = fetchMock.mock.calls[0] as unknown as [string];
    expect(url).toBe(`https://project.supabase.co/rest/v1/places?${query}`);
  });

  it('조건이 빠지면 요청 자체를 안 보낸다', async () => {
    /*
     * 조건 없는 DELETE는 테이블을 통째로 비웁니다. 만드는 쪽이 한 번
     * 틀리면 그것으로 끝인 일이라 받는 쪽도 확인합니다.
     */
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    await expect(deleteExpiredRows(config, 'places', '')).resolves.toMatchObject({ ok: false });
    await expect(
      deleteExpiredRows(config, 'places', 'status=neq.approved'),
    ).resolves.toMatchObject({ ok: false });
    await expect(
      deleteExpiredRows(config, 'places', 'created_at=lt.2026-05-10'),
    ).resolves.toMatchObject({ ok: false });

    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('putObject', () => {
  it('버킷과 경로에 그대로 쓰고 덮어쓰기를 켠다', async () => {
    const fetchMock = vi.fn(async () => ({ ok: true, status: 200, json: async () => ({}) }));
    vi.stubGlobal('fetch', fetchMock);

    const result = await putObject(config, 'backups', 'mon.json', '{"a":1}', 'application/json');

    expect(result).toEqual({ ok: true });
    const [url, init] = fetchMock.mock.calls[0] as unknown as [
      string,
      { headers: Record<string, string>; body: string },
    ];
    expect(url).toBe('https://project.supabase.co/storage/v1/object/backups/mon.json');
    // 요일 일곱 개가 돌아가며 덮이는 것이 스냅샷의 설계입니다.
    expect(init.headers['x-upsert']).toBe('true');
    expect(init.body).toBe('{"a":1}');
  });

  it('거절당하면 사유를 남긴다', async () => {
    vi.stubGlobal('fetch', async () => ({ ok: false, status: 404, json: async () => ({}) }));

    await expect(putObject(config, '없는버킷', 'a.json', '{}', 'application/json')).resolves.toMatchObject(
      { ok: false },
    );
  });
});
