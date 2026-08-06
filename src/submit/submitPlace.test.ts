import type { ValidatedDraft } from '../shared/validateDraft';
import { postSubmission } from './submitPlace';

const draft: ValidatedDraft = {
  location: { lat: 51.5296, lng: -0.0553 },
  name: 'Young V&A',
  address: 'E2 9PA',
  categorySlug: 'museum',
  summary: '아이가 직접 만지고 놀 수 있는 전시가 많아요.',
  links: [],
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
