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
