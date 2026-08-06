import { probeInstagram } from './_linkPreview';

const REEL = 'https://www.instagram.com/reel/Cabc123/';

/** 만료가 2026-09-01T00:00:00Z인 썸네일 주소. 6A961580이 그 시각(1788220800)의 16진수입니다. */
const THUMB = 'https://scontent.cdninstagram.com/v/t51.png?oe=6A961580&oh=abc';

const answering = (body: unknown, status = 200) =>
  vi.fn(async () => ({
    ok: status >= 200 && status < 300,
    status,
    text: async () => (typeof body === 'string' ? body : JSON.stringify(body)),
  })) as unknown as typeof globalThis.fetch;

/** 실제로 부른 주소. 토큰이 새어 들어가는지 보는 데도 씁니다. */
const calledWith = (fetch: typeof globalThis.fetch) =>
  (vi.mocked(fetch).mock.calls[0] as unknown as [string])[0];

describe('probeInstagram', () => {
  it('오는 것을 그대로 담아 돌려준다', async () => {
    const raw = {
      title: 'Tag a dad who needs this',
      author_name: 'cuddlecocoon',
      thumbnail_url: THUMB,
      thumbnail_width: 640,
      thumbnail_height: 800,
    };
    const result = await probeInstagram(REEL, { fetch: answering(raw) });

    expect(result.status).toBe(200);
    expect(result.body.found).toMatchObject({
      title: 'Tag a dad who needs this',
      authorName: 'cuddlecocoon',
      thumbnailUrl: THUMB,
      width: 640,
      height: 800,
    });
    // 다듬은 것과 별개로 원본이 남아야 합니다. 정찰의 목적이 이쪽입니다.
    expect(result.body.raw).toEqual(raw);
  });

  it('썸네일 주소의 만료 시각을 16진수로 읽는다', async () => {
    const result = await probeInstagram(REEL, {
      fetch: answering({ thumbnail_url: THUMB }),
    });

    // 10진수로 읽으면 1,788,220,800초가 아니라 6,996,151,580초가 되어
    // 서기 2191년이 나옵니다. 값이 그럴듯해서 틀린 줄도 모릅니다.
    expect(result.body.found?.expiresAt).toBe('2026-09-01T00:00:00.000Z');
  });

  it('만료 표시가 없으면 그 칸을 비운다', async () => {
    const result = await probeInstagram(REEL, {
      fetch: answering({ thumbnail_url: 'https://scontent.cdninstagram.com/v/t51.png' }),
    });

    // 없는 키와 "만료 없음"은 다릅니다. 짐작해서 채우면 안 됩니다.
    expect('expiresAt' in (result.body.found ?? {})).toBe(false);
  });

  it('토큰을 붙이지 않는다', async () => {
    const fetch = answering({});
    await probeInstagram(REEL, { fetch });

    // 토큰 없이 되는지가 이 정찰의 질문 절반입니다. 몰래 붙이면 답이 안 나옵니다.
    expect(calledWith(fetch)).not.toContain('access_token');
    expect(calledWith(fetch)).toContain(encodeURIComponent(REEL));
  });

  it('거절당해도 사유를 그대로 올린다', async () => {
    const error = { error: { message: 'An access token is required', code: 104 } };
    const result = await probeInstagram(REEL, { fetch: answering(error, 400) });

    // 여기가 500이면 화면에는 "문제가 생겼어요"만 뜹니다. 무엇을 고쳐야 하는지가
    // 대개 이 문장에 그대로 적혀 있는데, 폰에는 서버 로그를 볼 창구가 없습니다.
    expect(result.status).toBe(200);
    expect(result.body.message).toContain('400');
    expect(result.body.raw).toEqual(error);
  });

  it('JSON이 아닌 응답도 버리지 않는다', async () => {
    const result = await probeInstagram(REEL, { fetch: answering('<html>login</html>', 200) });

    // 로그인 벽에 막히면 HTML이 옵니다. 그 사실 자체가 답입니다.
    expect(result.body.raw).toBe('<html>login</html>');
  });

  it('인스타그램이 아닌 주소는 부르지도 않는다', async () => {
    const fetch = answering({});
    const result = await probeInstagram('https://evil.example.com/x', { fetch });

    // 익명 제출을 받는 서비스에서 "아무 주소나 서버가 열어본다"는 길을 열면
    // 우리 서버가 남의 심부름꾼이 됩니다.
    expect(result.status).toBe(400);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('http(s)가 아닌 주소를 막는다', async () => {
    const fetch = answering({});
    const result = await probeInstagram('javascript:alert(1)//instagram.com', { fetch });

    expect(result.status).toBe(400);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('비슷하게 생긴 남의 도메인을 막는다', async () => {
    const fetch = answering({});
    const result = await probeInstagram('https://instagram.com.evil.example/x', { fetch });

    expect(result.status).toBe(400);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('주소가 없으면 무엇을 넣어야 하는지 말한다', async () => {
    const result = await probeInstagram(undefined, { fetch: answering({}) });

    expect(result.status).toBe(400);
    expect(result.body.message).toContain('인스타그램');
  });

  it('연결이 끊기면 500이 아니라 502로 알린다', async () => {
    const fetch = vi.fn(async () => {
      throw new Error('network');
    }) as unknown as typeof globalThis.fetch;
    const result = await probeInstagram(REEL, { fetch });

    expect(result.status).toBe(502);
  });
});
