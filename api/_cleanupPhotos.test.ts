import { cleanupPhotos, type CleanupDeps } from './_cleanupPhotos';

const now = new Date('2026-08-08T12:00:00.000Z');
const daysAgo = (days: number) => new Date(now.getTime() - days * 86_400_000).toISOString();

const deps = (over: Partial<CleanupDeps> = {}): CleanupDeps => ({
  list: async () => ({ ok: true, objects: [{ path: '2026-07/버려진.jpg', createdAt: daysAgo(30) }] }),
  loadReferenced: async () => ({ ok: true, rows: [], truncated: false }),
  remove: async () => ({ ok: true, removed: 1 }),
  now,
  ...over,
});

describe('cleanupPhotos', () => {
  it('오래된 고아를 지우고 결과를 센다', async () => {
    const remove = vi.fn(async () => ({ ok: true as const, removed: 1 }));

    const result = await cleanupPhotos(deps({ remove }));

    expect(remove).toHaveBeenCalledWith(['2026-07/버려진.jpg']);
    expect(result).toMatchObject({ status: 200, body: { scanned: 1, removed: 1 } });
  });

  it('후기가 가리키는 사진은 넘긴다', async () => {
    const remove = vi.fn(async () => ({ ok: true as const, removed: 0 }));

    await cleanupPhotos(
      deps({
        loadReferenced: async () => ({
          ok: true,
          rows: [{ photos: [{ path: '2026-07/버려진.jpg' }] }],
          truncated: false,
        }),
        remove,
      }),
    );

    expect(remove).toHaveBeenCalledWith([]);
  });

  it('후기를 한 번에 다 못 봤으면 한 장도 안 지운다', async () => {
    /*
     * 못 본 행이 가리키는 사진을 "아무도 안 쓴다"로 읽으면 멀쩡한 후기의
     * 사진이 사라집니다. 잘못 남긴 파일은 내일 다시 볼 수 있지만 잘못 지운
     * 사진은 그것으로 끝입니다.
     */
    const remove = vi.fn(async () => ({ ok: true as const, removed: 0 }));
    const log = vi.fn();

    const result = await cleanupPhotos(
      deps({ loadReferenced: async () => ({ ok: true, rows: [], truncated: true }), remove, log }),
    );

    expect(remove).not.toHaveBeenCalled();
    expect(result).toMatchObject({ status: 200, body: { removed: 0 } });
    expect(log).toHaveBeenCalled();
  });

  it('목록을 못 읽으면 아무것도 안 지운다', async () => {
    const remove = vi.fn(async () => ({ ok: true as const, removed: 0 }));

    const result = await cleanupPhotos(
      deps({ list: async () => ({ ok: false, detail: '404' }), remove }),
    );

    expect(remove).not.toHaveBeenCalled();
    expect(result.status).toBe(502);
  });

  it('후기 조회가 실패해도 아무것도 안 지운다', async () => {
    const remove = vi.fn(async () => ({ ok: true as const, removed: 0 }));

    const result = await cleanupPhotos(
      deps({ loadReferenced: async () => ({ ok: false, detail: '401' }), remove }),
    );

    expect(remove).not.toHaveBeenCalled();
    expect(result.status).toBe(502);
  });

  it('실패 사유는 로그에만 남긴다', async () => {
    const log = vi.fn();

    const result = await cleanupPhotos(
      deps({ remove: async () => ({ ok: false, detail: '버킷 이름이 틀림' }), log }),
    );

    expect(log).toHaveBeenCalledWith(expect.stringContaining('버킷 이름이 틀림'));
    expect(JSON.stringify(result.body)).not.toContain('버킷');
  });
});
