import { fetchThumb } from './_linkThumb';

const PAGE = '<meta property="og:image" content="https://cdn.example.com/t.jpg">';

/** 페이지와 그림 두 번 부릅니다. 어느 쪽 답인지 주소로 가릅니다. */
const world = (options: { page?: string; type?: string; size?: number; imageStatus?: number } = {}) =>
  vi.fn(async (url: string) => {
    if (url.includes('/t.jpg')) {
      return {
        ok: (options.imageStatus ?? 200) < 400,
        status: options.imageStatus ?? 200,
        headers: { get: (): string => options.type ?? 'image/jpeg' },
        arrayBuffer: async () => new ArrayBuffer(options.size ?? 1000),
      };
    }
    return {
      ok: true,
      status: 200,
      headers: { get: (): string => 'text/html' },
      text: async () => options.page ?? PAGE,
    };
  }) as unknown as typeof globalThis.fetch;

const REEL = 'https://www.instagram.com/reel/Abc/';

describe('fetchThumb', () => {
  it('페이지의 og:image를 내려받는다', async () => {
    const found = await fetchThumb(REEL, { fetch: world() });

    expect(found?.contentType).toBe('image/jpeg');
    expect(found?.bytes.byteLength).toBe(1000);
  });

  it('제목도 함께 가져온다', async () => {
    const page = `${PAGE}<meta property="og:title" content="배터시 클래스">`;
    const found = await fetchThumb(REEL, { fetch: world({ page }) });

    expect(found?.title).toBe('배터시 클래스');
  });

  it('제목이 없으면 그 칸을 비운다', async () => {
    const found = await fetchThumb(REEL, { fetch: world() });

    // 없는 키와 빈 제목은 다릅니다.
    expect('title' in (found ?? {})).toBe(false);
  });

  it('og:image가 없으면 null이다', async () => {
    expect(await fetchThumb(REEL, { fetch: world({ page: '<html></html>' }) })).toBeNull();
  });

  it('그림이 아니면 받지 않는다', async () => {
    // HTML을 그림으로 받아 버킷에 넣으면 카드가 깨진 그림을 그립니다.
    expect(await fetchThumb(REEL, { fetch: world({ type: 'text/html' }) })).toBeNull();
  });

  it('charset이 붙어 와도 알아본다', async () => {
    const found = await fetchThumb(REEL, { fetch: world({ type: 'image/jpeg; charset=binary' }) });

    expect(found?.contentType).toBe('image/jpeg');
  });

  it('너무 큰 그림은 받지 않는다', async () => {
    // 헤더가 아니라 실제로 받은 크기를 봅니다. Content-Length는 거짓일 수 있습니다.
    expect(await fetchThumb(REEL, { fetch: world({ size: 5_000_000 }) })).toBeNull();
  });

  it('그림을 못 받아도 던지지 않는다', async () => {
    // 여기서 던지면 그림 하나 때문에 정정 승인 전체가 멈춥니다.
    expect(await fetchThumb(REEL, { fetch: world({ imageStatus: 404 }) })).toBeNull();
  });

  it('우리 내부를 가리키는 주소를 열지 않는다', async () => {
    const fetch = world();

    // 이런 주소가 링크로 들어오면 서버가 자기 내부망을 대신 훑어주는
    // 도구가 됩니다.
    for (const host of ['http://localhost/x', 'http://127.0.0.1/x', 'http://10.0.0.5/x', 'http://192.168.1.1/x', 'http://169.254.169.254/x', 'http://172.16.0.1/x']) {
      expect(await fetchThumb(host, { fetch })).toBeNull();
    }
    expect(fetch).not.toHaveBeenCalled();
  });

  it('og:image가 내부를 가리켜도 열지 않는다', async () => {
    /*
     * 바깥 페이지가 우리 내부 주소를 가리킬 수 있습니다. 링크 자체는
     * 멀쩡한 인스타 주소라 첫 검사를 지나갑니다.
     *
     * 가짜가 그 주소에 멀쩡한 그림을 주도록 둡니다. 안 그러면 이 테스트가
     * SSRF 검사가 아니라 콘텐츠 타입 검사 때문에 통과합니다 -- 실제로
     * 그렇게 짰다가 변이 테스트에서 걸렸습니다.
     */
    const internal = 'http://169.254.169.254/latest/meta-data/';
    const fetch = vi.fn(async (url: string) => {
      if (url === REEL) {
        return {
          ok: true,
          status: 200,
          headers: { get: (): string => 'text/html' },
          text: async () => `<meta property="og:image" content="${internal}">`,
        };
      }
      return {
        ok: true,
        status: 200,
        headers: { get: (): string => 'image/jpeg' },
        arrayBuffer: async () => new ArrayBuffer(1000),
      };
    }) as unknown as typeof globalThis.fetch;

    expect(await fetchThumb(REEL, { fetch })).toBeNull();
    // 페이지만 부르고 내부 주소는 건드리지 않아야 합니다.
    expect(vi.mocked(fetch).mock.calls).toHaveLength(1);
  });

  it('http(s)가 아니면 열지 않는다', async () => {
    const fetch = world();

    expect(await fetchThumb('file:///etc/passwd', { fetch })).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
  });

  it('연결이 끊겨도 던지지 않는다', async () => {
    const fetch = vi.fn(async () => {
      throw new Error('network');
    }) as unknown as typeof globalThis.fetch;

    expect(await fetchThumb(REEL, { fetch })).toBeNull();
  });
});
