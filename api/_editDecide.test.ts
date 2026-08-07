import {
  handleEditDecide,
  type EditDecideDeps,
  type PlaceNow,
  type StoredEdit,
} from './_editDecide';

const stored = (overrides: Partial<StoredEdit> = {}): StoredEdit => ({
  changes: { highChair: { from: false, to: true } },
  newCategorySlug: null,
  closed: false,
  confirmed: false,
  link: null,
  location: null,
  ...overrides,
});

const now = (overrides: Partial<PlaceNow> = {}): PlaceNow => ({
  categorySlug: 'cafe',
  attributes: { highChair: false, kidsMenu: true },
  links: [],
  location: { lat: 51.5036, lng: -0.0993 },
  ...overrides,
});

const deps = <T extends Partial<EditDecideDeps>>(over = {} as T) => ({
  loadEdit: vi.fn(async () => stored()),
  loadPlace: vi.fn(async () => now()),
  updatePlace: vi.fn(async (_id: string, _patch: Record<string, unknown>) => ({
    ok: true as const,
    changed: 1,
  })),
  updateEdit: vi.fn(async () => ({ ok: true as const, changed: 1 })),
  now: () => '2026-08-06T12:00:00.000Z',
  log: vi.fn(),
  ...over,
});

const approve = (extra: Record<string, unknown> = {}) => ({
  id: 'e1',
  placeId: 'scenery',
  from: 'pending',
  decision: 'approve',
  ...extra,
});

describe('handleEditDecide', () => {
  it('고른 줄을 지금 값 위에 얹어 저장한다', async () => {
    const d = deps();

    const outcome = await handleEditDecide(approve(), d);

    expect(outcome.status).toBe(200);
    // 안 건드린 키(kidsMenu)가 그대로 남아야 합니다. 제안에 없는 값을
    // 통째로 덮어쓰면 아무도 손대지 않은 정보가 사라집니다.
    expect(d.updatePlace.mock.calls[0][1]).toMatchObject({
      attributes: { highChair: true, kidsMenu: true },
    });
  });

  it('큐가 준 값이 아니라 지금 값을 다시 읽는다', async () => {
    const d = deps();

    await handleEditDecide(approve(), d);

    /*
     * 관리자가 카드를 열어둔 사이에 다른 제안이 승인됐을 수 있습니다.
     * 큐가 담아준 attributes로 계산하면 그 사이의 변경을 덮어씁니다.
     */
    expect(d.loadPlace).toHaveBeenCalledWith('scenery');
  });

  it('그새 바뀐 줄은 건너뛰고 그렇게 말한다', async () => {
    // 제안자는 '없음'을 봤는데 지금은 '있음'입니다. 그 사이 누가 고쳤습니다.
    const d = deps({ loadPlace: vi.fn(async () => now({ attributes: { highChair: true } })) });

    const outcome = await handleEditDecide(approve(), d);

    expect(d.updatePlace.mock.calls[0][1]).not.toHaveProperty('attributes');
    expect(outcome.body.message).toContain('그새');
    // 그래도 제안은 닫습니다. 안 닫으면 영영 줄에 남습니다.
    expect(d.updateEdit).toHaveBeenCalled();
  });

  it('고르지 않은 줄은 반영하지 않는다', async () => {
    const d = deps({
      loadEdit: vi.fn(async () =>
        stored({
          changes: {
            highChair: { from: false, to: true },
            kidsMenu: { from: true, to: false },
          },
        }),
      ),
    });

    await handleEditDecide(approve({ applyKeys: ['highChair'] }), d);

    // 한 줄은 맞고 한 줄은 틀린 제안이 가장 흔합니다.
    expect(d.updatePlace.mock.calls[0][1]).toMatchObject({
      attributes: { highChair: true, kidsMenu: true },
    });
  });

  it('빈 목록은 한 줄도 반영하지 말라는 뜻이다', async () => {
    const d = deps();

    const outcome = await handleEditDecide(approve({ applyKeys: [] }), d);

    // 안 보낸 것과 다릅니다. 안 보내면 전부입니다.
    expect(d.updatePlace.mock.calls[0][1]).not.toHaveProperty('attributes');
    expect(outcome.status).toBe(200);
  });

  it('제안에 없는 키를 보내면 무시한다', async () => {
    const d = deps();

    await handleEditDecide(approve({ applyKeys: ['highChair', '남의속성'] }), d);

    // 보낸 키를 그대로 쓰면 이 제안에 없는 속성을 건드릴 수 있습니다.
    expect(d.updatePlace.mock.calls[0][1]).toMatchObject({
      attributes: { highChair: true, kidsMenu: true },
    });
  });

  it('분류는 따로 골라야 바뀐다', async () => {
    const d = deps({ loadEdit: vi.fn(async () => stored({ newCategorySlug: 'restaurant' })) });

    await handleEditDecide(approve({ applyCategory: true }), d);

    expect(d.updatePlace.mock.calls[0][1]).toMatchObject({ category_slug: 'restaurant' });
  });

  it('분류를 안 고르면 그대로 둔다', async () => {
    const d = deps({ loadEdit: vi.fn(async () => stored({ newCategorySlug: 'restaurant' })) });

    await handleEditDecide(approve(), d);

    expect(d.updatePlace.mock.calls[0][1]).not.toHaveProperty('category_slug');
  });

  it('이미 그 분류면 보내지 않는다', async () => {
    const d = deps({ loadEdit: vi.fn(async () => stored({ newCategorySlug: 'cafe' })) });

    await handleEditDecide(approve({ applyCategory: true }), d);

    // 바꿀 게 없는데 patch에 넣으면 아무 일도 안 하면서 updated_at만 움직입니다.
    expect(d.updatePlace.mock.calls[0][1]).not.toHaveProperty('category_slug');
  });

  it('승인하면 확인한 날짜를 새로 고친다', async () => {
    const d = deps();

    await handleEditDecide(approve(), d);

    // 뭘 고쳤든 안 고쳤든, 누군가 가서 보고 왔다는 사실은 같습니다.
    expect(d.updatePlace.mock.calls[0][1]).toMatchObject({
      facts_checked_at: '2026-08-06T12:00:00.000Z',
    });
  });

  it('아무것도 안 바꾸는 확인도 날짜를 새로 고친다', async () => {
    const d = deps({
      loadEdit: vi.fn(async () => stored({ changes: {}, confirmed: true })),
    });

    const outcome = await handleEditDecide(approve(), d);

    /*
     * 확인만 있는 제출은 바꿀 속성이 없습니다. 그래도 updatePlace를 불러야
     * 합니다 -- 안 부르면 "반영할 게 없었어요"로 끝나고 확인이 통째로
     * 버려집니다. 이 기능의 전부가 그 한 칸입니다.
     */
    expect(d.updatePlace).toHaveBeenCalledWith('scenery', {
      facts_checked_at: '2026-08-06T12:00:00.000Z',
    });
    expect(outcome.status).toBe(200);
    expect(outcome.body.message).toContain('확인한 날짜');
  });

  it('그새 다 바뀌었어도 확인한 날짜는 새로 고친다', async () => {
    const d = deps({ loadPlace: vi.fn(async () => now({ attributes: { highChair: true } })) });

    const outcome = await handleEditDecide(approve(), d);

    // 반영할 줄이 없다고 해서 그 사람이 안 가본 것은 아닙니다.
    expect(d.updatePlace).toHaveBeenCalled();
    expect(outcome.body.message).toContain('확인한 날짜');
  });

  it('폐업을 승인하면 지도에서 내린다', async () => {
    const d = deps({ loadEdit: vi.fn(async () => stored({ closed: true, changes: {} })) });

    const outcome = await handleEditDecide(approve(), d);

    // 지우지 않습니다. 다시 열었을 때 되살릴 수 있어야 하고, 지우면 그
    // 장소에 달린 후기까지 함께 사라집니다.
    expect(d.updatePlace).toHaveBeenCalledWith('scenery', {
      status: 'rejected',
      reviewed_at: '2026-08-06T12:00:00.000Z',
      review_note: 'retired',
    });
    expect(outcome.status).toBe(200);
  });

  it('반영에 실패하면 제안을 닫지 않는다', async () => {
    const d = deps({
      updatePlace: vi.fn(async () => ({ ok: false as const, detail: 'column attributes is null' })),
    });

    const outcome = await handleEditDecide(approve(), d);

    /*
     * 여기서 제안만 승인으로 넘기면 관리자는 반영된 줄 아는데 지도는
     * 그대로입니다. 다시 눌러 통째로 시도하는 편이 낫습니다.
     */
    expect(outcome.status).toBe(502);
    expect(d.updateEdit).not.toHaveBeenCalled();
    expect(outcome.body.message).not.toContain('column');
  });

  it('폐업을 내리지 못하면 제안을 닫지 않는다', async () => {
    const d = deps({
      loadEdit: vi.fn(async () => stored({ closed: true, changes: {} })),
      updatePlace: vi.fn(async () => ({ ok: false as const, detail: '실패' })),
    });

    const outcome = await handleEditDecide(approve(), d);

    expect(outcome.status).toBe(502);
    expect(d.updateEdit).not.toHaveBeenCalled();
  });

  it('그 사이 장소가 지도에서 내려갔으면 제안을 닫지 않는다', async () => {
    const d = deps({
      updatePlace: vi.fn(async () => ({ ok: true as const, changed: 0 })),
    });

    const outcome = await handleEditDecide(approve(), d);

    /*
     * 반영은 지도에 올라가 있는 장소에만 합니다. 실패로 다루지 않으면
     * 제안이 승인으로 닫히는데 지도에는 아무 일도 안 일어난 채 남습니다 --
     * 가장 조용한 실패입니다.
     */
    expect(outcome.status).toBe(409);
    expect(outcome.body.message).toContain('지도에 없어요');
    expect(d.updateEdit).not.toHaveBeenCalled();
  });

  it('폐업도 장소가 이미 없으면 제안을 닫지 않는다', async () => {
    const d = deps({
      loadEdit: vi.fn(async () => stored({ closed: true, changes: {} })),
      updatePlace: vi.fn(async () => ({ ok: true as const, changed: 0 })),
    });

    const outcome = await handleEditDecide(approve(), d);

    expect(outcome.status).toBe(409);
    expect(d.updateEdit).not.toHaveBeenCalled();
  });

  it('내가 본 상태가 아니면 바꾸지 않는다', async () => {
    const d = deps({ updateEdit: vi.fn(async () => ({ ok: true as const, changed: 0 })) });

    const outcome = await handleEditDecide(approve(), d);

    // 판정한 뒤 뒤로가기로 캐시된 목록이 뜨고 같은 카드를 다시 누르면
    // 여기로 옵니다.
    expect(outcome.status).toBe(409);
  });

  /*
   * 핀 이동.
   *
   * 분류와 같은 자리입니다 -- 관리자가 그 줄을 골랐을 때만 반영합니다.
   */
  it('핀 이동을 고르면 장소의 좌표가 바뀐다', async () => {
    const d = deps({
      loadEdit: vi.fn(async () => stored({ changes: {}, location: { lat: 51.52, lng: -0.08 } })),
    });

    const outcome = await handleEditDecide(
      { id: 'e1', placeId: 'p1', from: 'pending', decision: 'approve', applyLocation: true },
      d as unknown as EditDecideDeps,
    );

    expect(outcome.status).toBe(200);
    expect(d.updatePlace.mock.calls[0][1]).toMatchObject({ lat: 51.52, lng: -0.08 });
  });

  it('핀 이동을 안 고르면 좌표를 건드리지 않는다', async () => {
    const d = deps({
      loadEdit: vi.fn(async () => stored({ location: { lat: 51.52, lng: -0.08 } })),
    });

    await handleEditDecide(
      { id: 'e1', placeId: 'p1', from: 'pending', decision: 'approve' },
      d as unknown as EditDecideDeps,
    );

    expect(d.updatePlace.mock.calls[0][1]).not.toHaveProperty('lat');
  });

  it('지금 자리와 같은 곳으로 옮기자면 좌표를 보내지 않는다', async () => {
    // 같은 값을 보내면 아무 일도 안 하면서 updated_at만 움직입니다.
    const d = deps({
      loadEdit: vi.fn(async () => stored({ location: { lat: 51.5036, lng: -0.0993 } })),
    });

    await handleEditDecide(
      { id: 'e1', placeId: 'p1', from: 'pending', decision: 'approve', applyLocation: true },
      d as unknown as EditDecideDeps,
    );

    expect(d.updatePlace.mock.calls[0][1]).not.toHaveProperty('lat');
  });

  it('거절은 장소를 건드리지 않는다', async () => {
    const d = deps();

    const outcome = await handleEditDecide(
      { id: 'e1', placeId: 'scenery', from: 'pending', decision: 'reject', reason: 'wrong' },
      d,
    );

    expect(outcome.status).toBe(200);
    expect(d.updatePlace).not.toHaveBeenCalled();
    expect(d.updateEdit).toHaveBeenCalledWith('e1', 'pending', {
      status: 'rejected',
      reviewed_at: '2026-08-06T12:00:00.000Z',
      review_note: 'wrong',
    });
  });

  it('거절 사유가 없거나 모르는 값이면 받지 않는다', async () => {
    const d = deps();

    for (const reason of [undefined, 'person', 'duplicate']) {
      const outcome = await handleEditDecide(
        { id: 'e1', placeId: 'scenery', from: 'pending', decision: 'reject', reason },
        d,
      );
      expect(outcome.status).toBe(400);
    }
    expect(d.updateEdit).not.toHaveBeenCalled();
  });

  it('되돌리기는 받지 않는다', async () => {
    const d = deps();

    const outcome = await handleEditDecide(approve({ decision: 'undo' }), d);

    /*
     * 승인이 places를 고치고 나면 되돌리려면 예전 값을 되써야 하는데, 그
     * 사이 또 누가 고쳤는지 알 수 없습니다. 잘못 승인한 값은 새 정정으로
     * 고칩니다.
     */
    expect(outcome.status).toBe(400);
    expect(d.updatePlace).not.toHaveBeenCalled();
    expect(d.updateEdit).not.toHaveBeenCalled();
  });

  it('없는 제안이나 없는 장소는 멈춘다', async () => {
    const missingEdit = deps({ loadEdit: vi.fn(async () => null) });
    expect((await handleEditDecide(approve(), missingEdit)).status).toBe(404);
    expect(missingEdit.updatePlace).not.toHaveBeenCalled();

    const missingPlace = deps({ loadPlace: vi.fn(async () => null) });
    expect((await handleEditDecide(approve(), missingPlace)).status).toBe(404);
    expect(missingPlace.updatePlace).not.toHaveBeenCalled();
  });

  it('보낸 내용이 모자라면 아무것도 하지 않는다', async () => {
    const d = deps();

    for (const raw of [
      null,
      'text',
      [],
      { id: 'e1', from: 'pending', decision: 'approve' },
      { id: 'e1', placeId: 'scenery', decision: 'approve' },
      { id: 'e1', placeId: 'scenery', from: 'nowhere', decision: 'approve' },
    ]) {
      expect((await handleEditDecide(raw, d)).status).toBe(400);
    }
    expect(d.updatePlace).not.toHaveBeenCalled();
    expect(d.updateEdit).not.toHaveBeenCalled();
  });

  it('승인하면 링크를 장소에 더한다', async () => {
    const updatePlace = vi.fn(async () => ({ ok: true as const, changed: 1 }));
    await handleEditDecide(
      { id: 'e1', placeId: 'p1', from: 'pending', decision: 'approve' },
      deps({
        loadEdit: async () => stored({ link: 'https://www.instagram.com/reel/Abc/' }),
        loadPlace: async () => now(),
        updatePlace,
      }),
    );

    const patch = (updatePlace.mock.calls[0] as unknown as [string, Record<string, unknown>])[1];
    expect(patch.links).toEqual([
      { url: 'https://www.instagram.com/reel/Abc/', kind: 'video' },
    ]);
  });

  it('이미 달린 링크는 더하지 않는다', async () => {
    const updatePlace = vi.fn(async () => ({ ok: true as const, changed: 1 }));
    await handleEditDecide(
      { id: 'e1', placeId: 'p1', from: 'pending', decision: 'approve' },
      deps({
        loadEdit: async () => stored({ link: 'https://x.com/a' }),
        loadPlace: async () => now({ links: [{ url: 'https://x.com/a', kind: 'page' }] }),
        updatePlace,
      }),
    );

    // 두 사람이 같은 릴스를 제보하는 일은 충분히 흔합니다.
    const patch = (updatePlace.mock.calls[0] as unknown as [string, Record<string, unknown>])[1];
    expect(patch.links).toBeUndefined();
  });

  it('지금 달린 것을 지우지 않고 뒤에 붙인다', async () => {
    const updatePlace = vi.fn(async () => ({ ok: true as const, changed: 1 }));
    await handleEditDecide(
      { id: 'e1', placeId: 'p1', from: 'pending', decision: 'approve' },
      deps({
        loadEdit: async () => stored({ link: 'https://x.com/new' }),
        loadPlace: async () => now({ links: [{ url: 'https://x.com/old', kind: 'page' }] }),
        updatePlace,
      }),
    );

    // 통째로 갈아끼우면 제안이 줄 서 있는 동안 붙은 링크가 조용히 사라집니다.
    const patch = (updatePlace.mock.calls[0] as unknown as [string, Record<string, unknown>])[1];
    expect(patch.links).toHaveLength(2);
    expect((patch.links as { url: string }[])[0].url).toBe('https://x.com/old');
  });

  it('붙이는 링크에만 썸네일을 받는다', async () => {
    const updatePlace = vi.fn(async () => ({ ok: true as const, changed: 1 }));
    const attachThumbs = vi.fn(async (links: { url: string; kind: 'video' | 'page' }[]) =>
      links.map((link) => ({ ...link, thumbPath: '2026-08/x.jpg' })),
    );

    await handleEditDecide(
      { id: 'e1', placeId: 'p1', from: 'pending', decision: 'approve' },
      deps({
        loadEdit: async () => stored({ link: 'https://x.com/new' }),
        loadPlace: async () => now({ links: [{ url: 'https://x.com/old', kind: 'page' }] }),
        updatePlace,
        attachThumbs,
      }),
    );

    // 이미 달려 있던 것은 승인할 때 이미 받았습니다. 또 두드릴 이유가 없습니다.
    expect(attachThumbs).toHaveBeenCalledWith([{ url: 'https://x.com/new', kind: 'page' }]);

    const patch = (updatePlace.mock.calls[0] as unknown as [string, Record<string, unknown>])[1];
    expect(patch.links).toEqual([
      { url: 'https://x.com/old', kind: 'page' },
      { url: 'https://x.com/new', kind: 'page', thumbPath: '2026-08/x.jpg' },
    ]);
  });

  it('썸네일을 붙이는 함수가 없어도 승인된다', async () => {
    const updatePlace = vi.fn(async () => ({ ok: true as const, changed: 1 }));
    const result = await handleEditDecide(
      { id: 'e1', placeId: 'p1', from: 'pending', decision: 'approve' },
      deps({
        loadEdit: async () => stored({ link: 'https://x.com/new' }),
        loadPlace: async () => now(),
        updatePlace,
      }),
    );

    expect(result.status).toBe(200);
    const patch = (updatePlace.mock.calls[0] as unknown as [string, Record<string, unknown>])[1];
    expect(patch.links).toEqual([{ url: 'https://x.com/new', kind: 'page' }]);
  });
});
