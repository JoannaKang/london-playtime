import { attachThumbs } from './_attachThumbs';

const REEL = 'https://www.instagram.com/reel/Abc/';

const world = (page = '<meta property="og:image" content="https://cdn/t.jpg">') =>
  vi.fn(async (url: string) => {
    if (url.includes('/t.jpg')) {
      return {
        ok: true,
        status: 200,
        headers: { get: (): string => 'image/jpeg' },
        arrayBuffer: async () => new ArrayBuffer(10),
      };
    }
    return { ok: true, status: 200, headers: { get: (): string => 'text/html' }, text: async () => page };
  }) as unknown as typeof globalThis.fetch;

const deps = (overrides: Partial<Parameters<typeof attachThumbs>[1]> = {}) => ({
  fetch: world(),
  upload: vi.fn(async () => ({ ok: true as const })),
  newId: () => 'abc123',
  now: () => new Date('2026-08-06T00:00:00Z'),
  ...overrides,
});

describe('attachThumbs', () => {
  it('받아서 버킷에 넣고 경로를 붙인다', async () => {
    const d = deps();
    const [link] = await attachThumbs([{ url: REEL, kind: 'video' }], d);

    expect(link.thumbPath).toBe('2026-08/abc123.jpg');
    expect(d.upload).toHaveBeenCalledWith('2026-08/abc123.jpg', expect.anything(), 'image/jpeg');
  });

  it('제목도 함께 붙인다', async () => {
    const page = '<meta property="og:image" content="https://cdn/t.jpg"><meta property="og:title" content="배터시">';
    const [link] = await attachThumbs([{ url: REEL, kind: 'video' }], deps({ fetch: world(page) }));

    expect(link.title).toBe('배터시');
  });

  it('사람이 적은 제목을 덮지 않는다', async () => {
    const page = '<meta property="og:image" content="https://cdn/t.jpg"><meta property="og:title" content="남의 제목">';
    const [link] = await attachThumbs(
      [{ url: REEL, kind: 'video', title: '내가 적은 것' }],
      deps({ fetch: world(page) }),
    );

    expect(link.title).toBe('내가 적은 것');
  });

  it('이미 있는 것은 다시 안 받는다', async () => {
    const d = deps();
    const [link] = await attachThumbs([{ url: REEL, kind: 'video', thumbPath: '기존/1.jpg' }], d);

    // 승인을 되돌렸다가 다시 누를 때마다 남의 서버를 두드릴 이유가 없습니다.
    expect(link.thumbPath).toBe('기존/1.jpg');
    expect(d.fetch).not.toHaveBeenCalled();
  });

  it('그림을 못 가져와도 링크는 살린다', async () => {
    const d = deps({ fetch: world('<html></html>') });
    const [link] = await attachThumbs([{ url: REEL, kind: 'video' }], d);

    // 카드가 글자만으로 그려질 뿐입니다. 승인을 멈추면 인스타가 잠깐
    // 느린 날 관리자가 아무것도 승인하지 못합니다.
    expect(link).toEqual({ url: REEL, kind: 'video' });
  });

  it('저장에 실패해도 링크는 살린다', async () => {
    const d = deps({ upload: vi.fn(async () => ({ ok: false as const, detail: '버킷 없음' })) });
    const [link] = await attachThumbs([{ url: REEL, kind: 'video' }], d);

    expect('thumbPath' in link).toBe(false);
  });

  it('형식에 맞는 확장자를 붙인다', async () => {
    const fetch = vi.fn(async (url: string) => {
      if (url.includes('/t.jpg')) {
        return {
          ok: true,
          status: 200,
          headers: { get: (): string => 'image/webp' },
          arrayBuffer: async () => new ArrayBuffer(10),
        };
      }
      return {
        ok: true,
        status: 200,
        headers: { get: (): string => 'text/html' },
        text: async () => '<meta property="og:image" content="https://cdn/t.jpg">',
      };
    }) as unknown as typeof globalThis.fetch;

    const [link] = await attachThumbs([{ url: REEL, kind: 'video' }], deps({ fetch }));
    expect(link.thumbPath).toBe('2026-08/abc123.webp');
  });

  it('빈 목록에는 아무것도 안 한다', async () => {
    const d = deps();
    expect(await attachThumbs([], d)).toEqual([]);
    expect(d.fetch).not.toHaveBeenCalled();
  });
});
