import { probeInstagram } from './_linkPreview';

const REEL = 'https://www.instagram.com/reel/Cabc123/';

/** 만료가 2026-09-01T00:00:00Z인 썸네일 주소. 6A961580이 그 시각(1788220800)의 16진수입니다. */
const THUMB = 'https://scontent.cdninstagram.com/v/t51.png?oe=6A961580&oh=abc';

/**
 * oEmbed와 게시물 페이지, 두 곳을 부릅니다.
 *
 * 하나로 답하면 어느 쪽이 무엇을 줬는지 갈리지 않습니다.
 */
const answering = (body: unknown, status = 200, page = '') =>
  vi.fn(async (url: string) => {
    const target = url.includes('instagram_oembed') ? body : page;
    const code = url.includes('instagram_oembed') ? status : 200;
    return {
      ok: code >= 200 && code < 300,
      status: code,
      text: async () => (typeof target === 'string' ? target : JSON.stringify(target)),
    };
  }) as unknown as typeof globalThis.fetch;

/** oEmbed를 부른 주소. 페이지 호출과 섞이지 않게 골라냅니다. */
const oembedCalls = (fetch: typeof globalThis.fetch) =>
  (vi.mocked(fetch).mock.calls as unknown as [string][])
    .map(([url]) => url)
    .filter((url) => url.includes('instagram_oembed'));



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
    expect(oembedCalls(fetch)[0]).not.toContain('access_token');
    expect(oembedCalls(fetch)[0]).toContain(encodeURIComponent(REEL));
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

  it('게시물 페이지에서 og:image를 읽는다', async () => {
    const page = `<html><head>
      <meta property="og:image" content="${THUMB.replace('&', '&amp;')}">
      <meta property="og:title" content="cuddlecocoon on Instagram">
    </head></html>`;
    const result = await probeInstagram(REEL, { fetch: answering({}, 200, page) });

    // oEmbed가 썸네일을 안 주기로 한 뒤 메타가 가리킨 길입니다.
    expect(result.body.page?.ogImage).toBe(THUMB);
    expect(result.body.page?.ogTitle).toBe('cuddlecocoon on Instagram');
  });

  it('주소 안의 &amp;를 풀어서 읽는다', async () => {
    const page = `<meta property="og:image" content="https://x/y.jpg?a=1&amp;b=2">`;
    const result = await probeInstagram(REEL, { fetch: answering({}, 200, page) });

    // 안 풀면 주소가 통째로 틀려서 그림이 안 뜹니다.
    expect(result.body.page?.ogImage).toBe('https://x/y.jpg?a=1&b=2');
  });

  it('한글이 숫자 참조로 와도 읽는다', async () => {
    // 인스타는 한글을 통째로 이렇게 보냅니다. 안 풀면 제목이 못 읽는 글자가 됩니다.
    const page = '<meta property="og:title" content="&#xad6d;&#xbbfc; on Instagram">';
    const result = await probeInstagram(REEL, { fetch: answering({}, 200, page) });

    expect(result.body.page?.ogTitle).toBe('국민 on Instagram');
  });

  it('10진수 참조도 읽는다', async () => {
    const page = '<meta property="og:title" content="&#44397;&#48124;">';
    const result = await probeInstagram(REEL, { fetch: answering({}, 200, page) });

    expect(result.body.page?.ogTitle).toBe('국민');
  });

  it('기본 다국어 평면 밖의 글자도 읽는다', async () => {
    // 인스타 제목에 이런 것이 섞여 옵니다. 서로게이트 쌍을 다뤄야 합니다.
    const page = '<meta property="og:title" content="&#x1d4d9;&#x1f9df;">';
    const result = await probeInstagram(REEL, { fetch: answering({}, 200, page) });

    expect(result.body.page?.ogTitle).toBe('\u{1d4d9}\u{1f9df}');
  });

  it('말이 안 되는 참조는 지어내지 않고 그대로 둔다', async () => {
    const page = '<meta property="og:title" content="&#xffffffff; 어쩌고">';
    const result = await probeInstagram(REEL, { fetch: answering({}, 200, page) });

    expect(result.body.page?.ogTitle).toBe('&#xffffffff; 어쩌고');
  });

  it('&amp;를 먼저 풀어서 없던 태그를 만들지 않는다', async () => {
    const page = '<meta property="og:title" content="&amp;lt;script&amp;gt;">';
    const result = await probeInstagram(REEL, { fetch: answering({}, 200, page) });

    // &amp;를 먼저 풀면 &lt;가 되고 그것이 다시 <로 풀려 원문에 없던 태그가 생깁니다.
    expect(result.body.page?.ogTitle).toBe('&lt;script&gt;');
  });

  it('content가 먼저 오는 형태도 읽는다', async () => {
    const page = `<meta content="https://x/y.jpg" property="og:image">`;
    const result = await probeInstagram(REEL, { fetch: answering({}, 200, page) });

    // 어느 순서로 오는지 가정하면 그 가정 하나로 아무것도 못 읽습니다.
    expect(result.body.page?.ogImage).toBe('https://x/y.jpg');
  });

  it('og:image의 만료 시각도 읽는다', async () => {
    const page = `<meta property="og:image" content="${THUMB}">`;
    const result = await probeInstagram(REEL, { fetch: answering({}, 200, page) });

    // 찍히면 이쪽 길로 가도 복사는 해야 한다는 뜻입니다.
    expect(result.body.page?.expiresAt).toBe('2026-09-01T00:00:00.000Z');
  });

  it('로그인 벽으로 보이면 그렇다고 표시한다', async () => {
    const page = '<html><body><form id="loginForm"></form></body></html>';
    const result = await probeInstagram(REEL, { fetch: answering({}, 200, page) });

    expect(result.body.page?.looksLikeLogin).toBe(true);
    expect(result.body.page?.ogImage).toBeUndefined();
  });

  it('og:image가 있으면 로그인 벽으로 보지 않는다', async () => {
    const page = `<meta property="og:image" content="https://x/y.jpg"><a href="/accounts/login/">로그인</a>`;
    const result = await probeInstagram(REEL, { fetch: answering({}, 200, page) });

    // 인스타 페이지에는 로그인 링크가 늘 있습니다. 그림이 왔으면 벽이 아닙니다.
    expect(result.body.page?.looksLikeLogin).toBeUndefined();
  });

  it('페이지를 못 열어도 oEmbed 결과는 남긴다', async () => {
    const fetch = vi.fn(async (url: string) => {
      if (url.includes('instagram_oembed')) {
        return { ok: true, status: 200, text: async () => JSON.stringify({ width: 658 }) };
      }
      throw new Error('막힘');
    }) as unknown as typeof globalThis.fetch;

    const result = await probeInstagram(REEL, { fetch });

    // 절반이라도 답이 나오면 정찰은 성공입니다.
    expect(result.status).toBe(200);
    expect(result.body.raw).toEqual({ width: 658 });
    expect(result.body.page?.status).toBe(0);
  });

  it('연결이 끊기면 500이 아니라 502로 알린다', async () => {
    const fetch = vi.fn(async () => {
      throw new Error('network');
    }) as unknown as typeof globalThis.fetch;
    const result = await probeInstagram(REEL, { fetch });

    expect(result.status).toBe(502);
  });
});
