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

/** 한 번 넘긴 뒤 목적지를 주는 가짜. */
const redirectTo = (destination: string, then: ReturnType<typeof world>) =>
  vi.fn(async (url: string, init?: RequestInit) => {
    if (url === REEL) {
      return {
        ok: false,
        status: 302,
        headers: { get: (key: string) => (key === 'location' ? destination : null) },
      };
    }
    return (then as unknown as (u: string, i?: RequestInit) => unknown)(url, init);
  }) as unknown as typeof globalThis.fetch;

describe('넘김을 따라갈 때', () => {
  it('중간에 내부를 가리키면 멈춘다', async () => {
    /*
     * 첫 주소는 멀쩡한 인스타 주소라 검사를 지나갑니다. 검사를 첫 걸음에서만
     * 하면 남의 서버가 302 한 번으로 우리 내부망을 열게 만들 수 있습니다.
     */
    const fetch = redirectTo('http://169.254.169.254/latest/meta-data/', world());

    expect(await fetchThumb(REEL, { fetch })).toBeNull();
    // 넘김 응답 한 번만 받고 그 목적지는 부르지 않습니다.
    expect(vi.mocked(fetch).mock.calls).toHaveLength(1);
  });

  it('바깥으로 가는 넘김은 따라간다', async () => {
    // 짧은 주소와 http→https 정리 때문에 한두 번은 늘 있습니다.
    const fetch = redirectTo('https://www.instagram.com/p/Abc/', world());

    expect(await fetchThumb(REEL, { fetch })).not.toBeNull();
  });

  it('끝없이 도는 넘김은 포기한다', async () => {
    const fetch = vi.fn(async () => ({
      ok: false,
      status: 302,
      headers: { get: () => 'https://example.com/next' },
    })) as unknown as typeof globalThis.fetch;

    expect(await fetchThumb(REEL, { fetch })).toBeNull();
    expect(vi.mocked(fetch).mock.calls.length).toBeLessThanOrEqual(5);
  });
});

describe('내부를 가리키는 다른 표기', () => {
  it('숫자 표기를 바꿔 써도 막는다', async () => {
    // new URL()이 10진수·16진수·8진수·짧은 꼴을 127.0.0.1로 펴줍니다.
    const fetch = world();

    for (const host of [
      'http://2130706433/x',
      'http://0x7f000001/x',
      'http://127.1/x',
      'http://0177.0.0.1/x',
      'http://0.0.0.0/x',
    ]) {
      expect(await fetchThumb(host, { fetch })).toBeNull();
    }
    expect(fetch).not.toHaveBeenCalled();
  });

  it('IPv6와 이름 변형도 막는다', async () => {
    const fetch = world();

    for (const host of [
      'http://[::1]/x',
      'http://[::ffff:127.0.0.1]/x',
      'http://[fd00::1]/x',
      'http://[fe80::1]/x',
      'http://localhost./x',
      'http://db.internal/x',
      'http://printer.local/x',
    ]) {
      expect(await fetchThumb(host, { fetch })).toBeNull();
    }
    expect(fetch).not.toHaveBeenCalled();
  });

  it('평범한 바깥 주소는 그대로 통과한다', async () => {
    // 막는 데 열중하다 진짜 링크를 막으면 기능이 통째로 죽습니다.
    for (const host of ['https://www.hackney.gov.uk/libraries', 'https://172.32.0.1/x', 'https://100.128.0.1/x']) {
      expect(await fetchThumb(host, { fetch: world() })).not.toBeNull();
    }
  });
});
