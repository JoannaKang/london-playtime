import { postReview } from './submitReview';

const draft = { placeId: 'london-fields', body: '물놀이터는 6월 첫 주부터 열었어요.' };

const responding = (init: { ok?: boolean; status?: number; body?: unknown }) =>
  vi.fn(async () => ({
    ok: init.ok ?? true,
    status: init.status ?? 200,
    json: async () => {
      if (init.body === undefined) throw new SyntaxError('not json');
      return init.body;
    },
  }));

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('postReview', () => {
  it('후기를 후기 주소로 보낸다', async () => {
    const fetchMock = responding({ ok: true, status: 201, body: { message: '보냈어요.' } });
    vi.stubGlobal('fetch', fetchMock);

    const result = await postReview(draft);

    expect(result.ok).toBe(true);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/reviews');
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body as string)).toEqual(draft);
  });

  it('서버가 한국어로 말해주면 그대로 전한다', async () => {
    vi.stubGlobal(
      'fetch',
      responding({ ok: false, status: 400, body: { message: '후기에는 링크를 넣을 수 없어요.' } }),
    );

    const result = await postReview(draft);

    // 우리가 다시 지어내면 서버가 아는 것보다 부정확해집니다.
    expect(result).toEqual({
      ok: false,
      message: '후기에는 링크를 넣을 수 없어요.',
      status: 400,
    });
  });

  it('우리 응답이 아니면 상태 번호를 남긴다', async () => {
    vi.stubGlobal('fetch', responding({ ok: false, status: 502 }));

    const result = await postReview(draft);

    // 함수가 배포 안 됐는지, 프록시가 끼어들었는지, 죽었는지 구분할 단서입니다.
    expect(result).toMatchObject({ ok: false, detail: 'HTTP 502' });
  });

  it('연결이 끊기면 적은 내용이 남아 있다고 말한다', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('Failed to fetch');
      }),
    );

    const result = await postReview(draft);

    // 이동 중에는 자주 끊깁니다. 다시 쓰라고 하면 아무도 안 씁니다.
    expect(result).toMatchObject({ ok: false });
    if (!result.ok) {
      expect(result.message).toContain('적은 내용은 그대로');
      expect(result.detail).toContain('Failed to fetch');
    }
  });

  it('빈 문구를 받으면 우리 문구로 대신한다', async () => {
    vi.stubGlobal('fetch', responding({ ok: false, status: 400, body: { message: '' } }));

    const result = await postReview(draft);

    // 빈 말풍선을 띄우면 무엇이 잘못됐는지 알 수 없습니다.
    if (!result.ok) expect(result.message.length).toBeGreaterThan(0);
  });
});
