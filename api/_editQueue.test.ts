import { handleEditQueue, readQueueKind } from './_editQueue';

const row = (overrides: Record<string, unknown> = {}) => ({
  id: 'e1',
  place_id: 'scenery',
  changes: { highChair: { from: false, to: true } },
  category_slug: null,
  closed: false,
  note: null,
  status: 'pending',
  created_at: '2026-08-06T09:00:00.000Z',
  places: { name: 'Scenery', category_slug: 'cafe', attributes: { highChair: false } },
  ...overrides,
});

const deps = (rows: unknown = [row()]) => ({
  select: vi.fn(async (_query: string) => ({ ok: true as const, rows })),
  log: vi.fn(),
});

describe('handleEditQueue', () => {
  it('대기 중인 것을 오래 기다린 순서로 물어본다', async () => {
    const d = deps();

    await handleEditQueue('pending', d);

    // 정정은 틀린 정보가 지도에 떠 있는 시간입니다. 미룰수록 그만큼
    // 누군가 헛걸음합니다.
    const [query] = d.select.mock.calls[0];
    expect(query).toContain('status=eq.pending');
    expect(query).toContain('order=created_at.asc');
  });

  it('처리한 것은 최근 순서로 물어본다', async () => {
    const d = deps();

    await handleEditQueue('reviewed', d);

    const [query] = d.select.mock.calls[0];
    expect(query).toContain('status=in.(approved,rejected)');
    expect(query).toContain('order=reviewed_at.desc');
  });

  it('장소의 지금 값을 함께 물어본다', async () => {
    const d = deps();

    const outcome = await handleEditQueue('pending', d);

    /*
     * 제안만으로는 판정할 수 없습니다. "하이체어 있음으로 바꿔주세요"가
     * 맞는 제안인지는 지금 뭐라고 되어 있는지 알아야 갈립니다.
     */
    expect(d.select.mock.calls[0][0]).toContain('places(name,category_slug,attributes,lat,lng)');
    expect(outcome.body.edits?.[0].place).toEqual({
      name: 'Scenery',
      categorySlug: 'cafe',
      attributes: { highChair: false },
    });
  });

  it('모양이 어긋난 행은 줄에서 빠진다', async () => {
    const d = deps([row(), row({ id: 'e2', places: null })]);

    const outcome = await handleEditQueue('pending', d);

    // 지금 값을 모르면 무엇이 바뀌는지 보여줄 수 없습니다.
    expect(outcome.body.edits).toHaveLength(1);
  });

  it('조회에 실패하면 사유를 그대로 전하지 않는다', async () => {
    const d = {
      select: vi.fn(async () => ({
        ok: false as const,
        detail: 'column place_edits.closed does not exist',
      })),
      log: vi.fn(),
    };

    const outcome = await handleEditQueue('pending', d);

    // 관리자 화면이라도 브라우저에 남고, 컬럼 이름이 들어 있습니다.
    expect(outcome.status).toBe(502);
    expect(outcome.body.message).not.toContain('column');
    expect(d.log).toHaveBeenCalledWith('column place_edits.closed does not exist');
  });
});

describe('readQueueKind', () => {
  it('모르는 값은 대기 줄로 본다', () => {
    // 주소를 손으로 고쳐 넣은 값이 판정된 것을 대기 줄로 보이게 하면 안 됩니다.
    expect(readQueueKind('reviewed')).toBe('reviewed');
    expect(readQueueKind('approved')).toBe('pending');
    expect(readQueueKind(undefined)).toBe('pending');
  });

  it('링크 칸을 함께 물어본다', async () => {
    const select = vi.fn(async () => ({ ok: true as const, rows: [] }));
    await handleEditQueue('pending', { select });

    /*
     * 이 칸을 빠뜨리면 링크만 더하는 제안이 줄에서 통째로 사라집니다.
     * toEdit이 "아무것도 안 바뀌는 제안"으로 보고 버리기 때문입니다.
     * 저장은 됐는데 관리자에게 안 보이는, 가장 알아채기 어려운 실패입니다.
     */
    expect((select.mock.calls[0] as unknown as [string])[0]).toContain('link');
  });
});
