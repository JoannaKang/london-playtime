import { postJson } from './postJson';

/** fetch가 무엇으로 불렸는지 보려고 마지막 호출을 꺼냅니다. */
const lastCall = (mock: ReturnType<typeof vi.fn>) =>
  mock.mock.calls[mock.mock.calls.length - 1] as [string, RequestInit];

const answers = (status: number, body: unknown = {}) =>
  vi.fn(async () => ({ ok: status < 400, status, json: async () => body }));

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('postJson', () => {
  it('토큰을 안 주면 Authorization 헤더를 붙이지 않는다', async () => {
    const fetchMock = answers(201);
    vi.stubGlobal('fetch', fetchMock);

    await postJson('/api/places', { name: 'Young V&A' });

    const headers = lastCall(fetchMock)[1].headers as Record<string, string>;
    expect(headers.authorization).toBeUndefined();
    expect(headers['content-type']).toBe('application/json');
  });

  it('토큰을 주면 Bearer로 실어 보낸다', async () => {
    const fetchMock = answers(201);
    vi.stubGlobal('fetch', fetchMock);

    await postJson('/api/admin/places', { name: 'Young V&A' }, '토큰값');

    const headers = lastCall(fetchMock)[1].headers as Record<string, string>;
    expect(headers.authorization).toBe('Bearer 토큰값');
  });

  it('서버가 한국어로 알려주면 그대로 전하고 상태 코드도 남긴다', async () => {
    vi.stubGlobal('fetch', answers(401, { message: '권한이 없어요.' }));

    const result = await postJson('/api/admin/places', {}, '만료된토큰');

    // 부르는 쪽이 "다른 경로로 다시 해볼 만한 실패인가"를 판단합니다.
    // 401이면 토큰이 만료됐을 뿐이라 평소 경로로 되돌아갈 수 있습니다.
    expect(result).toEqual({ ok: false, message: '권한이 없어요.', status: 401 });
  });

  it('우리 서버가 만든 응답이 아니어도 상태 코드는 남긴다', async () => {
    vi.stubGlobal('fetch', answers(404, '<html>Not Found</html>'));

    const result = await postJson('/api/admin/places', {});

    // 함수가 배포되지 않은 경우입니다. 사용자 문구만으로는 구분이 안 됩니다.
    expect(result).toMatchObject({ ok: false, status: 404, detail: 'HTTP 404' });
  });

  it.each([403, 429])('%d로 막히면 기다렸다 다시 하라고 말한다', async (status) => {
    /*
     * 방화벽 속도 제한에 걸린 경우입니다. 우리 코드에 닿기도 전에 잘려서
     * 답에 우리 문구가 없습니다.
     *
     * 「보내지 못했어요」만 보면 사람은 곧바로 다시 누르고, 그러면 같은
     * 문에 또 막힙니다. 기다리면 열린다는 것을 알아야 기다립니다.
     */
    vi.stubGlobal('fetch', answers(status, '<html>Forbidden</html>'));

    const result = await postJson('/api/places', {});

    expect(result).toMatchObject({ ok: false, status });
    expect((result as { message: string }).message).toContain('잠시 뒤');
    // 어느 경우든 적은 것은 지키고, 그렇다고 말해줍니다.
    expect((result as { message: string }).message).toContain('그대로 있어요');
  });

  it('막힌 것이 아닌 실패는 기다리라고 하지 않는다', async () => {
    // 함수가 없거나 죽은 것은 기다린다고 열리지 않습니다.
    vi.stubGlobal('fetch', answers(500, '<html>Error</html>'));

    const result = await postJson('/api/places', {});

    expect((result as { message: string }).message).not.toContain('잠시 뒤');
  });

  it('서버가 우리 문구를 보냈으면 403이어도 그것을 쓴다', async () => {
    /*
     * `/api/admin/*`의 관리자 확인이 403을 보냅니다. 그건 기다린다고
     * 열리는 문이 아니라 애초에 권한이 없는 것이라, 서버가 하는 말이 맞습니다.
     */
    vi.stubGlobal('fetch', answers(403, { message: '권한이 없어요.' }));

    const result = await postJson('/api/admin/places', {});

    expect(result).toMatchObject({ ok: false, status: 403, message: '권한이 없어요.' });
  });

  it('연결이 끊기면 상태 코드가 없다', async () => {
    vi.stubGlobal('fetch', async () => {
      throw new Error('Failed to fetch');
    });

    const result = await postJson('/api/places', {});

    // 서버가 아무 말도 안 했습니다. 여기에 코드를 지어내면 부르는 쪽이
    // 서버의 답으로 착각합니다.
    expect(result).toMatchObject({ ok: false });
    expect(result).not.toHaveProperty('status');
  });

  it('성공하면 던지지 않고 결과로 돌려준다', async () => {
    vi.stubGlobal('fetch', answers(201, { message: '보냈어요.' }));

    expect(await postJson('/api/places', {})).toEqual({ ok: true });
  });
});
