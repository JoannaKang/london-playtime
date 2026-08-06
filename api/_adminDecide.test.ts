import { handleDecide } from './_adminDecide';

const NOW = '2026-08-04T09:00:00.000Z';

const changing = (changed = 1) => vi.fn(async () => ({ ok: true as const, changed }));

const decide = (body: unknown, update = changing()) =>
  handleDecide(body, { update, now: () => NOW }).then((response) => ({ response, update }));

/** update가 어떤 값으로 불렸는지 봅니다. */
const callOf = (update: ReturnType<typeof changing>) =>
  update.mock.calls[0] as unknown as [string, string, Record<string, unknown>];

describe('handleDecide', () => {
  it('승인하면 지도에 올라갈 상태로 바꾼다', async () => {
    const { response, update } = await decide({
      id: '37eb2ee8',
      from: 'pending',
      decision: 'approve',
    });

    expect(response.status).toBe(200);
    const [id, from, patch] = callOf(update);
    expect([id, from]).toEqual(['37eb2ee8', 'pending']);
    expect(patch).toEqual({ status: 'approved', reviewed_at: NOW, review_note: null });
  });

  it('클라이언트가 보낸 status는 쓰지 않는다', async () => {
    const { update } = await decide({
      id: '37eb2ee8',
      from: 'pending',
      decision: 'approve',
      status: 'rejected',
    });

    // 보내는 것은 decision이고, 그것이 어떤 status가 되는지는 서버가 정합니다.
    expect(callOf(update)[2]).toMatchObject({ status: 'approved' });
  });

  it('거절하면 사유를 함께 남긴다', async () => {
    const { update } = await decide({
      id: '37eb2ee8',
      from: 'pending',
      decision: 'reject',
      reason: 'duplicate',
    });

    // 같은 곳이 세 번 들어왔다는 건 인기 신호입니다. 사유가 데이터가 됩니다.
    expect(callOf(update)[2]).toEqual({
      status: 'rejected',
      reviewed_at: NOW,
      review_note: 'duplicate',
    });
  });

  it('모르는 사유로는 거절하지 못한다', async () => {
    const { response, update } = await decide({
      id: '37eb2ee8',
      from: 'pending',
      decision: 'reject',
      reason: '내맘대로',
    });

    // DB의 CHECK 제약에 걸려 죽는 것보다 여기서 한국어로 답하는 편이 낫습니다.
    expect(response.status).toBe(400);
    expect(update).not.toHaveBeenCalled();
  });

  it('사유 없이 거절하지 못한다', async () => {
    const { response } = await decide({ id: '37eb2ee8', from: 'pending', decision: 'reject' });

    expect(response.status).toBe(400);
  });

  it('되돌리면 판정하기 전으로 완전히 되돌린다', async () => {
    const { update } = await decide({
      id: '37eb2ee8',
      from: 'approved',
      decision: 'undo',
    });

    // reviewed_at을 남겨두면 "처리한 것" 목록과 대기 줄에 동시에 있게 됩니다.
    expect(callOf(update)[2]).toEqual({
      status: 'pending',
      reviewed_at: null,
      review_note: null,
    });
  });

  it('내가 본 상태를 조건으로 함께 보낸다', async () => {
    const { update } = await decide({ id: '37eb2ee8', from: 'approved', decision: 'undo' });

    expect(callOf(update)[1]).toBe('approved');
  });

  it('이미 처리된 건이면 되살리지 않는다', async () => {
    const { response } = await decide(
      { id: '37eb2ee8', from: 'pending', decision: 'reject', reason: 'spam' },
      changing(0),
    );

    // 승인 뒤 뒤로가기로 캐시된 목록이 뜨고 거기서 같은 카드를 거절하면
    // 여기로 옵니다. 통과시키면 지도에 올라간 장소가 조용히 내려갑니다.
    expect(response.status).toBe(409);
    expect(response.body.message).toBe('이 건은 이미 처리했어요.');
  });

  it('모르는 결정은 받지 않는다', async () => {
    const { response, update } = await decide({
      id: '37eb2ee8',
      from: 'pending',
      decision: 'delete',
    });

    expect(response.status).toBe(400);
    expect(update).not.toHaveBeenCalled();
  });

  it('모르는 상태를 조건으로 보내면 받지 않는다', async () => {
    const { response } = await decide({ id: '37eb2ee8', from: '아무거나', decision: 'approve' });

    expect(response.status).toBe(400);
  });

  it('id가 없으면 받지 않는다', async () => {
    expect((await decide({ from: 'pending', decision: 'approve' })).response.status).toBe(400);
    expect((await decide({ id: '', from: 'pending', decision: 'approve' })).response.status).toBe(
      400,
    );
  });

  it('본문이 객체가 아니면 읽지 못했다고 답한다', async () => {
    expect((await decide('문자열')).response.status).toBe(400);
    expect((await decide(null)).response.status).toBe(400);
  });

  it('저장에 실패하면 사유를 감춘다', async () => {
    const log = vi.fn();
    const response = await handleDecide(
      { id: '37eb2ee8', from: 'pending', decision: 'approve' },
      {
        update: async () => ({ ok: false, detail: '42501: permission denied for table places' }),
        log,
      },
    );

    expect(response.status).toBe(502);
    expect(response.body.message).not.toMatch(/places|permission/);
    expect(log).toHaveBeenCalledWith(expect.stringContaining('permission denied'));
  });

  it('승인할 때 링크의 썸네일을 붙인다', async () => {
    const update = vi.fn(async () => ({ ok: true as const, changed: 1 }));
    const attachThumbs = vi.fn(async (links: { url: string; kind: 'video' | 'page' }[]) =>
      links.map((link) => ({ ...link, thumbPath: '2026-08/x.jpg' })),
    );

    await handleDecide(
      { id: 'a', from: 'pending', decision: 'approve' },
      {
        update,
        loadLinks: async () => [{ url: 'https://x.com/a', kind: 'video' }],
        attachThumbs,
      },
    );

    const patch = (update.mock.calls[0] as unknown as [string, string, Record<string, unknown>])[2];
    expect(patch.links).toEqual([
      { url: 'https://x.com/a', kind: 'video', thumbPath: '2026-08/x.jpg' },
    ]);
  });

  it('거절할 때는 남의 서버를 두드리지 않는다', async () => {
    const attachThumbs = vi.fn(async () => []);
    await handleDecide(
      { id: 'a', from: 'pending', decision: 'reject', reason: 'spam' },
      {
        update: async () => ({ ok: true, changed: 1 }),
        loadLinks: async () => [{ url: 'https://x.com/a', kind: 'video' }],
        attachThumbs,
      },
    );

    // 지도에 안 올릴 것의 그림을 받아 버킷에 넣을 이유가 없습니다.
    expect(attachThumbs).not.toHaveBeenCalled();
  });

  it('이미 붙어 있으면 다시 받지 않는다', async () => {
    const attachThumbs = vi.fn(async () => []);
    await handleDecide(
      { id: 'a', from: 'pending', decision: 'approve' },
      {
        update: async () => ({ ok: true, changed: 1 }),
        loadLinks: async () => [{ url: 'https://x.com/a', kind: 'video', thumbPath: '기존.jpg' }],
        attachThumbs,
      },
    );

    expect(attachThumbs).not.toHaveBeenCalled();
  });

  it('링크가 없으면 부르지 않는다', async () => {
    const attachThumbs = vi.fn(async () => []);
    await handleDecide(
      { id: 'a', from: 'pending', decision: 'approve' },
      { update: async () => ({ ok: true, changed: 1 }), loadLinks: async () => [], attachThumbs },
    );

    expect(attachThumbs).not.toHaveBeenCalled();
  });

  it('썸네일을 붙이는 길이 없어도 승인된다', async () => {
    // 이 단계가 안 돌아도 장소는 지도에 올라야 합니다.
    const result = await handleDecide(
      { id: 'a', from: 'pending', decision: 'approve' },
      { update: async () => ({ ok: true, changed: 1 }) },
    );

    expect(result.status).toBe(200);
  });
});
