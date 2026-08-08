import {
  snapshotPath,
  SNAPSHOT_LIMIT,
  takeSnapshot,
  type SnapshotDeps,
  type SnapshotTable,
} from './_snapshot';

/** 2026-08-08은 토요일입니다. */
const now = new Date('2026-08-08T04:00:00.000Z');

const deps = (over: Partial<SnapshotDeps> = {}): SnapshotDeps => ({
  read: async () => ({ ok: true, rows: [{ id: 'a' }] }),
  write: async () => ({ ok: true }),
  now,
  ...over,
});

describe('snapshotPath', () => {
  it('요일로 이름을 짓는다', () => {
    expect(snapshotPath(new Date('2026-08-08T00:00:00Z'))).toBe('sat.json');
    expect(snapshotPath(new Date('2026-08-09T00:00:00Z'))).toBe('sun.json');
    expect(snapshotPath(new Date('2026-08-10T00:00:00Z'))).toBe('mon.json');
  });

  it('여드레 뒤에는 같은 이름으로 돌아온다', () => {
    // 일곱 개로 고정됩니다. 그래서 지우는 코드가 필요 없습니다.
    expect(snapshotPath(new Date('2026-08-08T00:00:00Z'))).toBe(
      snapshotPath(new Date('2026-08-15T00:00:00Z')),
    );
  });
});

describe('takeSnapshot', () => {
  it('세 테이블을 담아 요일 이름으로 쓴다', async () => {
    const write = vi.fn(async (_path: string, _body: string) => ({ ok: true as const }));

    const result = await takeSnapshot(deps({ write }));

    expect(result).toMatchObject({
      ok: true,
      path: 'sat.json',
      rows: { places: 1, place_reviews: 1, place_edits: 1 },
    });

    const [path, body] = write.mock.calls[0];
    expect(path).toBe('sat.json');
    const saved = JSON.parse(body) as { takenAt: string; tables: Record<string, unknown[]> };
    expect(Object.keys(saved.tables)).toEqual(['places', 'place_reviews', 'place_edits']);
    // 쓰기가 며칠 실패해 있었다면 요일만으로는 언제 것인지 알 수 없습니다.
    expect(saved.takenAt).toBe(now.toISOString());
  });

  it('한 테이블이라도 못 읽으면 아무것도 안 쓴다', async () => {
    /*
     * 반쯤 담긴 파일로 지난주의 멀쩡한 사본을 덮으면, 정작 필요한 날
     * 열어보고 나서야 비어 있다는 것을 알게 됩니다.
     */
    const write = vi.fn(async (_path: string, _body: string) => ({ ok: true as const }));
    const log = vi.fn();

    const result = await takeSnapshot(
      deps({
        read: async (table: SnapshotTable) =>
          table === 'place_reviews'
            ? { ok: false, detail: '연결 끊김' }
            : { ok: true, rows: [{ id: 'a' }] },
        write,
        log,
      }),
    );

    expect(write).not.toHaveBeenCalled();
    expect(result.ok).toBe(false);
    expect(log).toHaveBeenCalledWith(expect.stringContaining('연결 끊김'));
  });

  it('한 테이블이 한도만큼 오면 아무것도 안 쓴다', async () => {
    // 잘린 사본은 반쯤 담긴 파일과 같습니다.
    const write = vi.fn(async (_path: string, _body: string) => ({ ok: true as const }));
    const full = Array.from({ length: SNAPSHOT_LIMIT }, () => ({ id: 'x' }));

    const result = await takeSnapshot(deps({ read: async () => ({ ok: true, rows: full }), write }));

    expect(write).not.toHaveBeenCalled();
    expect(result.ok).toBe(false);
  });

  it('목록이 아닌 것이 오면 아무것도 안 쓴다', async () => {
    const write = vi.fn(async (_path: string, _body: string) => ({ ok: true as const }));

    const result = await takeSnapshot(
      deps({ read: async () => ({ ok: true, rows: { message: '오류' } }), write }),
    );

    expect(write).not.toHaveBeenCalled();
    expect(result.ok).toBe(false);
  });

  it('빈 테이블은 정상이다', async () => {
    // 아직 후기가 하나도 없는 것은 고장이 아닙니다.
    const result = await takeSnapshot(deps({ read: async () => ({ ok: true, rows: [] }) }));

    expect(result).toMatchObject({ ok: true, rows: { places: 0 } });
  });

  it('쓰기가 실패하면 실패로 알린다', async () => {
    const log = vi.fn();

    const result = await takeSnapshot(
      deps({ write: async () => ({ ok: false, detail: '버킷 없음' }), log }),
    );

    expect(result.ok).toBe(false);
    expect(log).toHaveBeenCalledWith(expect.stringContaining('버킷 없음'));
  });
});
