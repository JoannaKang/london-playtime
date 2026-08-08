import { purgeOld, purgeQuery, RETENTION_DAYS, type PurgeTable } from './_purgeOld';

const now = new Date('2026-08-08T12:00:00.000Z');

describe('purgeQuery', () => {
  it('승인된 것은 건드리지 않는다', () => {
    // 지도에 올라간 장소와 후기는 지도에 있는 동안 남습니다.
    expect(purgeQuery(now)).toContain('status=neq.approved');
  });

  it('방침에 적힌 90일을 센다', () => {
    const query = purgeQuery(now);

    // 2026-08-08에서 90일 전은 2026-05-10입니다.
    expect(query).toContain(encodeURIComponent('2026-05-10T12:00:00.000Z'));
    expect(RETENTION_DAYS).toBe(90);
  });

  it('시각 조건이 반드시 들어간다', () => {
    /*
     * 조건 없는 DELETE는 테이블을 통째로 비웁니다. PostgREST는 그걸
     * 막아주지 않습니다.
     */
    expect(purgeQuery(now)).toContain('created_at=lt.');
  });
});

describe('purgeOld', () => {
  it('세 테이블을 모두 훑는다', async () => {
    const remove = vi.fn(async (_table: PurgeTable, _query: string) => ({
      ok: true as const,
      removed: 2,
    }));

    const result = await purgeOld({ remove, now });

    expect(remove.mock.calls.map((call) => call[0])).toEqual([
      'places',
      'place_reviews',
      'place_edits',
    ]);
    expect(result).toEqual({
      ok: true,
      removed: { places: 2, place_reviews: 2, place_edits: 2 },
    });
  });

  it('모든 테이블에 같은 조건을 보낸다', async () => {
    const remove = vi.fn(async (_table: PurgeTable, _query: string) => ({
      ok: true as const,
      removed: 0,
    }));

    await purgeOld({ remove, now });

    for (const call of remove.mock.calls) {
      expect(call[1]).toBe(purgeQuery(now));
    }
  });

  it('하나가 실패해도 나머지는 계속한다', async () => {
    // 셋은 서로를 안 기다립니다. 하나가 막혔다고 나머지 약속까지 못 지킬
    // 이유가 없습니다.
    const remove = vi.fn(async (table: PurgeTable, _query: string) =>
      table === 'places'
        ? { ok: false as const, detail: '권한 없음' }
        : { ok: true as const, removed: 1 },
    );
    const log = vi.fn();

    const result = await purgeOld({ remove, now, log });

    expect(remove).toHaveBeenCalledTimes(3);
    expect(result.ok).toBe(false);
    expect(result.removed).toEqual({ place_reviews: 1, place_edits: 1 });
    expect(log).toHaveBeenCalledWith(expect.stringContaining('권한 없음'));
  });
});
