import type { ValidatedDraft } from '../shared/validateDraft';
import { postDirectSubmission, postSubmission } from './submitPlace';

const draft: ValidatedDraft = {
  location: { lat: 51.5296, lng: -0.0553 },
  name: 'Young V&A',
  address: 'E2 9PA',
  categorySlug: 'museum',
  summary: '아이가 직접 만지고 놀 수 있는 전시가 많아요.',
  link: '',
  attributes: { changingTable: true },
};

const jsonResponse = (status: number, body: unknown): Response =>
  ({
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  }) as Response;

describe('postSubmission', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('검증을 통과한 초안을 서버로 보낸다', async () => {
    const fetchMock = vi.fn(async () => jsonResponse(201, {}));
    vi.stubGlobal('fetch', fetchMock);

    await postSubmission(draft);

    const [url, options] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/places');
    expect(options.method).toBe('POST');
    expect(JSON.parse(options.body as string)).toEqual(draft);
  });

  it('status나 id를 보내지 않는다', async () => {
    const fetchMock = vi.fn(async () => jsonResponse(201, {}));
    vi.stubGlobal('fetch', fetchMock);

    await postSubmission(draft);

    // 클라이언트가 status를 정할 수 있으면 승인 절차가 없는 것과 같습니다.
    const body = JSON.parse((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body as string);
    expect(body).not.toHaveProperty('status');
    expect(body).not.toHaveProperty('id');
  });

  it('서버가 알려준 이유를 그대로 전한다', async () => {
    vi.stubGlobal('fetch', async () => jsonResponse(400, { message: '이미 등록된 장소예요.' }));

    // 우리가 다시 지어내면 서버가 아는 것보다 부정확해집니다.
    await expect(postSubmission(draft)).resolves.toEqual({
      ok: false,
      message: '이미 등록된 장소예요.',
      status: 400,
    });
  });

  it('이유를 알 수 없어도 적은 내용이 남아 있다고 말한다', async () => {
    vi.stubGlobal('fetch', async () => jsonResponse(500, '서버 오류'));

    const result = await postSubmission(draft);
    expect(result).toMatchObject({ ok: false });
    expect(result).toHaveProperty('message', expect.stringContaining('그대로 있어요'));
  });

  it('본문이 JSON이 아니어도 무너지지 않는다', async () => {
    vi.stubGlobal('fetch', async () => ({
      ok: false,
      status: 502,
      json: async () => {
        throw new Error('JSON이 아닙니다');
      },
    }));

    // 프록시가 끼어들면 HTML이 옵니다.
    await expect(postSubmission(draft)).resolves.toMatchObject({ ok: false });
  });

  it('연결이 끊기면 사용자 잘못이 아니라고 말한다', async () => {
    vi.stubGlobal('fetch', async () => {
      throw new Error('network');
    });

    // 이동 중 모바일 데이터로 보내는 요청은 자주 끊깁니다. 흔한 일입니다.
    await expect(postSubmission(draft)).resolves.toMatchObject({
      ok: false,
      message: '연결이 끊겼어요. 적은 내용은 그대로 있어요.',
    });
  });

  it('실패를 예외로 던지지 않는다', async () => {
    vi.stubGlobal('fetch', async () => {
      throw new Error('network');
    });

    // 흔한 일을 예외로 다루면 부르는 쪽이 매번 try를 두르게 됩니다.
    await expect(postSubmission(draft)).resolves.toBeDefined();
  });
});

describe('원인 알려주기', () => {
  it('우리 서버의 응답이 아니면 상태 코드를 남긴다', async () => {
    vi.stubGlobal('fetch', async () => ({
      ok: false,
      status: 404,
      json: async () => {
        throw new Error('JSON이 아닙니다');
      },
    }));

    // 함수가 배포되지 않았거나, 프록시가 끼어들었거나, 죽은 경우입니다.
    // 사용자 문구만으로는 어느 쪽인지 구분할 수 없습니다.
    const result = await postSubmission(draft);
    expect(result).toMatchObject({ ok: false, detail: 'HTTP 404' });
  });

  it('연결이 끊긴 이유도 남긴다', async () => {
    vi.stubGlobal('fetch', async () => {
      throw new Error('Failed to fetch');
    });

    const result = await postSubmission(draft);
    expect(result).toHaveProperty('detail', 'Failed to fetch');
  });
});

describe('postDirectSubmission', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('관리자 경로로 토큰을 실어 보낸다', async () => {
    const fetchMock = vi.fn(async () => jsonResponse(201, {}));
    vi.stubGlobal('fetch', fetchMock);

    const result = await postDirectSubmission(draft, '토큰값');

    const [path, options] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(path).toBe('/api/admin/places');
    expect((options.headers as Record<string, string>).authorization).toBe('Bearer 토큰값');
    // 화면이 짐작하지 않고 실제로 일어난 일을 받아 적게 합니다.
    expect(result).toEqual({ ok: true, approved: true });
  });

  it('토큰이 만료됐으면 평소 경로로 다시 보낸다', async () => {
    const fetchMock = vi.fn(async (path: string) =>
      path === '/api/admin/places'
        ? jsonResponse(401, { message: '권한이 없어요.' })
        : jsonResponse(201, {}),
    );
    vi.stubGlobal('fetch', fetchMock);

    const result = await postDirectSubmission(draft, '만료된토큰');

    // 폼을 채우는 동안 한 시간이 지나는 일이 실제로 일어납니다. 여기서
    // 끝내면 방금 적은 장소가 통째로 사라집니다. 관리자가 아니게 됐을
    // 뿐이지 장소가 틀린 것은 아닙니다.
    expect(fetchMock.mock.calls.map(([path]) => path)).toEqual([
      '/api/admin/places',
      '/api/places',
    ]);
    // 승인 대기로 들어갔으므로 승인됐다고 말하지 않습니다.
    expect(result).toEqual({ ok: true, fellBack: true });
  });

  it('관리자가 아니어도 평소 경로로 다시 보낸다', async () => {
    const fetchMock = vi.fn(async (path: string) =>
      path === '/api/admin/places'
        ? jsonResponse(403, { message: '권한이 없어요.' })
        : jsonResponse(201, {}),
    );
    vi.stubGlobal('fetch', fetchMock);

    expect(await postDirectSubmission(draft, '남의토큰')).toEqual({ ok: true, fellBack: true });
  });

  it('내용이 틀린 것은 다시 보내지 않는다', async () => {
    const fetchMock = vi.fn(async () => jsonResponse(400, { message: '이름을 적어주세요.' }));
    vi.stubGlobal('fetch', fetchMock);

    const result = await postDirectSubmission(draft, '토큰값');

    // 같은 내용을 다시 보내면 같은 이유로 또 실패합니다. 두 번 실패하는
    // 동안 사용자는 두 배로 기다립니다.
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(result).toMatchObject({ ok: false, message: '이름을 적어주세요.' });
  });

  it('저장 실패도 다시 보내지 않는다', async () => {
    const fetchMock = vi.fn(async () =>
      jsonResponse(502, { message: '저장하지 못했어요. 잠시 뒤 다시 보내주세요.' }),
    );
    vi.stubGlobal('fetch', fetchMock);

    await postDirectSubmission(draft, '토큰값');

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('되돌아간 경로에서도 실패하면 그 사유를 전한다', async () => {
    const fetchMock = vi.fn(async (path: string) =>
      path === '/api/admin/places'
        ? jsonResponse(401, { message: '권한이 없어요.' })
        : jsonResponse(502, { message: '저장하지 못했어요. 잠시 뒤 다시 보내주세요.' }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const result = await postDirectSubmission(draft, '만료된토큰');

    // "권한이 없어요"를 보여주면 안 됩니다. 그건 이미 지나간 문제고,
    // 지금 막고 있는 것은 저장 실패입니다.
    expect(result).toMatchObject({ message: '저장하지 못했어요. 잠시 뒤 다시 보내주세요.' });
  });
});
