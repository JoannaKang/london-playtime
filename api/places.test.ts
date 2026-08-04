import handler from './places';

/**
 * 껍데기 자체를 확인합니다.
 *
 * 배포에서 한 번 죽은 자리라서 계약을 눈에 보이게 묶어둡니다. 런타임이
 * 어떤 서명으로 부르는지는 테스트가 대신 알아낼 수 없지만, 우리가 믿기로
 * 한 계약(status().json()으로 답한다)이 지켜지는지는 여기서 지킵니다.
 */

const valid = {
  location: { lat: 51.5128, lng: -0.1274 },
  name: 'Dishoom Covent Garden',
  address: '12 Upper St Martins Lane, London WC2H 9FB',
  categorySlug: 'restaurant',
  summary: '유모차 끌고 들어가도 아무도 눈치 안 주고, 하이체어도 넉넉해요.',
  attributes: { highChair: true },
};

/** 런타임이 넘겨주는 응답 객체를 흉내냅니다. */
const spyResponse = () => {
  const sent: { status?: number; payload?: unknown } = {};
  const response = {
    status(code: number) {
      sent.status = code;
      return response;
    },
    json(payload: unknown) {
      sent.payload = payload;
    },
  };
  return { response, sent };
};

/** 본문을 미리 풀어주지 않는 런타임을 흉내냅니다. */
const streaming = (raw: string) => ({
  method: 'POST',
  async *[Symbol.asyncIterator]() {
    yield raw;
  },
});

const call = async (request: object) => {
  const { response, sent } = spyResponse();
  // 런타임의 서명을 흉내내는 자리라 여기서만 타입을 눌러 씁니다.
  await handler(request as never, response as never);
  return sent;
};

beforeEach(() => {
  vi.stubEnv('VITE_SUPABASE_URL', 'https://project.supabase.co');
  vi.stubEnv('SUPABASE_SECRET_KEY', 'secret');
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('POST /api/places', () => {
  it('제출을 받아 저장한다', async () => {
    const fetchMock = vi.fn(async () => ({ ok: true, status: 201 }));
    vi.stubGlobal('fetch', fetchMock);

    const sent = await call({ method: 'POST', body: valid });

    expect(sent.status).toBe(201);
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it('본문을 미리 풀어주지 않아도 읽는다', async () => {
    vi.stubGlobal('fetch', async () => ({ ok: true, status: 201 }));

    // 런타임마다 다릅니다. 어느 쪽이든 받습니다.
    const sent = await call(streaming(JSON.stringify(valid)));

    expect(sent.status).toBe(201);
  });

  it('JSON이 아닌 본문은 읽지 못했다고 답한다', async () => {
    const sent = await call(streaming('이건 JSON이 아닙니다'));

    expect(sent.status).toBe(400);
  });

  it('POST가 아니면 받지 않는다', async () => {
    const sent = await call({ method: 'GET' });

    // 주소창에 직접 쳐서 함수가 살아 있는지 확인할 때 보게 되는 응답입니다.
    expect(sent.status).toBe(405);
    expect(sent.payload).toEqual({ message: '이 주소로는 보낼 수 없어요.' });
  });

  it('환경변수가 없으면 부르기 전에 멈춘다', async () => {
    vi.stubEnv('SUPABASE_SECRET_KEY', '');
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    const sent = await call({ method: 'POST', body: valid });

    expect(sent.status).toBe(503);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('예상 못 한 예외에도 응답을 남긴다', async () => {
    vi.stubGlobal('fetch', () => {
      throw new Error('예상 못 한 것');
    });

    // 응답 없이 끝나면 사용자는 이유 없는 500 페이지만 봅니다.
    const sent = await call({ method: 'POST', body: valid });

    expect(sent.status).toBeGreaterThanOrEqual(500);
    expect(sent.payload).toHaveProperty('message');
  });
});
