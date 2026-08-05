import type { PlaceStatus } from '../src/shared/place';
import type { PlaceReview } from '../src/shared/review';
import { handleReviewDecide, type ReviewDecideDeps } from './_reviewDecide';

const review = (overrides: Partial<PlaceReview> = {}): PlaceReview => ({
  id: 'r1',
  placeId: 'london-fields',
  body: '물놀이터는 6월 첫 주부터 열었어요.',
  photos: [{ path: '2026-08/a.jpg' }, { path: '2026-08/b.jpg' }],
  status: 'pending',
  createdAt: '2026-08-01T09:00:00.000Z',
  ...overrides,
});

/*
 * 기본값은 전부 통과하는 대역입니다. 확인하려는 것만 갈아끼웁니다.
 *
 * 갈아끼우는 것을 제네릭으로 받습니다. Partial로 받으면 스프레드 결과가
 * 합집합이 되어 mock 정보가 사라지고, 무엇이 어떤 인자로 불렸는지 물어볼
 * 수 없게 됩니다.
 */
const deps = <T extends Partial<ReviewDecideDeps>>(over = {} as T) => ({
  update: vi.fn(async (_id: string, _from: PlaceStatus, _patch: Record<string, unknown>) => ({
    ok: true as const,
    changed: 1,
  })),
  movePhoto: vi.fn(async (_path: string, _direction: 'publish' | 'unpublish') => ({
    ok: true as const,
  })),
  load: vi.fn(async (_id: string) => review() as PlaceReview | null),
  now: () => '2026-08-06T00:00:00.000Z',
  ...over,
});

const approve = { id: 'r1', from: 'pending', decision: 'approve' };

describe('handleReviewDecide', () => {
  it('승인하면 사진을 공개 버킷으로 옮기고 상태를 바꾼다', async () => {
    const d = deps();

    const outcome = await handleReviewDecide(approve, d);

    expect(outcome.status).toBe(200);
    // 글의 상태만 바꾸면 지도에는 사진 있는 후기로 보이는데 그림이 안 뜹니다.
    expect(d.movePhoto).toHaveBeenCalledWith('2026-08/a.jpg', 'publish');
    expect(d.movePhoto).toHaveBeenCalledWith('2026-08/b.jpg', 'publish');
    expect(d.update).toHaveBeenCalledWith('r1', 'pending', {
      status: 'approved',
      reviewed_at: '2026-08-06T00:00:00.000Z',
      review_note: null,
      photos: [{ path: '2026-08/a.jpg' }, { path: '2026-08/b.jpg' }],
    });
  });

  it('관리자가 고른 사진만 남긴다', async () => {
    const d = deps();

    await handleReviewDecide({ ...approve, keepPhotos: ['2026-08/b.jpg'] }, d);

    /*
     * 글은 멀쩡한데 사진에 남의 아이 얼굴만 있는 경우가 가장 흔할 텐데,
     * 전체 거절이면 좋은 글이 버려지고 전체 승인이면 얼굴이 공개로 갑니다.
     */
    expect(d.movePhoto).toHaveBeenCalledTimes(1);
    expect(d.movePhoto).toHaveBeenCalledWith('2026-08/b.jpg', 'publish');
    expect(d.update.mock.calls[0][2].photos).toEqual([{ path: '2026-08/b.jpg' }]);
  });

  it('빈 목록을 보내면 사진을 다 뺀다', async () => {
    const d = deps();

    await handleReviewDecide({ ...approve, keepPhotos: [] }, d);

    // 빈 배열은 "다 빼주세요"고, 안 보낸 것은 "고르지 않았으니 전부"입니다.
    expect(d.movePhoto).not.toHaveBeenCalled();
    expect(d.update.mock.calls[0][2].photos).toEqual([]);
  });

  it('이 후기의 것이 아닌 경로는 옮기지 않는다', async () => {
    const d = deps();

    await handleReviewDecide({ ...approve, keepPhotos: ['2026-08/남의사진.jpg'] }, d);

    // 보낸 경로를 그대로 쓰면 상관없는 파일을 공개 버킷으로 옮길 수 있습니다.
    expect(d.movePhoto).not.toHaveBeenCalled();
    expect(d.update.mock.calls[0][2].photos).toEqual([]);
  });

  it('사진을 하나라도 못 옮기면 상태를 바꾸지 않는다', async () => {
    const log = vi.fn();
    const d = deps({
      movePhoto: vi.fn(async (path: string) =>
        path.endsWith('b.jpg') ? { ok: false as const, detail: 'Object not found' } : { ok: true as const },
      ),
      log,
    });

    const outcome = await handleReviewDecide(approve, d);

    // 승인해두고 사진만 빠지면 "사진 있는 후기"로 보이는데 그림이 안 뜹니다.
    expect(outcome.status).toBe(502);
    expect(d.update).not.toHaveBeenCalled();
    expect(log).toHaveBeenCalledWith(expect.stringContaining('Object not found'));
  });

  it('거절하면 사유를 남기고 사진은 옮기지 않는다', async () => {
    const d = deps();

    const outcome = await handleReviewDecide(
      { id: 'r1', from: 'pending', decision: 'reject', reason: 'person' },
      d,
    );

    expect(outcome.status).toBe(200);
    // 거절한 사진을 공개 버킷으로 옮길 이유가 없고, 지금 지우면 되돌리기가
    // 불가능해집니다.
    expect(d.movePhoto).not.toHaveBeenCalled();
    expect(d.update.mock.calls[0][2]).toMatchObject({ status: 'rejected', review_note: 'person' });
  });

  it('사유 없이 거절할 수 없다', async () => {
    const d = deps();

    const outcome = await handleReviewDecide({ id: 'r1', from: 'pending', decision: 'reject' }, d);

    expect(outcome.status).toBe(400);
    expect(d.update).not.toHaveBeenCalled();
  });

  it('장소용 거절 사유는 후기에 쓸 수 없다', async () => {
    const d = deps();

    // 후기 목록에 "이미 있는 곳"이 나타나면 안 됩니다. 같은 사실을 두 사람이
    // 쓴 것은 중복이 아니라 확증입니다.
    const outcome = await handleReviewDecide(
      { id: 'r1', from: 'pending', decision: 'reject', reason: 'duplicate' },
      d,
    );

    expect(outcome.status).toBe(400);
    expect(d.update).not.toHaveBeenCalled();
  });

  it('승인을 되돌리면 사진도 대기 버킷으로 되돌린다', async () => {
    const d = deps({ load: vi.fn(async () => review({ status: 'approved' })) });

    await handleReviewDecide({ id: 'r1', from: 'approved', decision: 'undo' }, d);

    // 빼먹으면 지도에는 안 보이는데 사진은 공개 주소로 열립니다.
    expect(d.movePhoto).toHaveBeenCalledWith('2026-08/a.jpg', 'unpublish');
    expect(d.movePhoto).toHaveBeenCalledWith('2026-08/b.jpg', 'unpublish');
    expect(d.update.mock.calls[0][2]).toEqual({
      status: 'pending',
      reviewed_at: null,
      review_note: null,
    });
  });

  it('거절을 되돌릴 때는 사진을 건드리지 않는다', async () => {
    const d = deps({ load: vi.fn(async () => review({ status: 'rejected' })) });

    await handleReviewDecide({ id: 'r1', from: 'rejected', decision: 'undo' }, d);

    // 옮긴 적이 없습니다.
    expect(d.movePhoto).not.toHaveBeenCalled();
  });

  it('사진을 못 되돌려도 판정은 되돌린다', async () => {
    const log = vi.fn();
    const d = deps({
      load: vi.fn(async () => review({ status: 'approved' })),
      movePhoto: vi.fn(async () => ({ ok: false as const, detail: 'Object not found' })),
      log,
    });

    const outcome = await handleReviewDecide({ id: 'r1', from: 'approved', decision: 'undo' }, d);

    // 되돌리기가 사진 때문에 막히면 잘못 누른 판정을 고칠 방법이 사라집니다.
    expect(outcome.status).toBe(200);
    expect(d.update).toHaveBeenCalled();
    expect(log).toHaveBeenCalled();
  });

  it('없는 후기는 사진을 건드리기 전에 멈춘다', async () => {
    const d = deps({ load: vi.fn(async () => null) });

    const outcome = await handleReviewDecide(approve, d);

    expect(outcome.status).toBe(404);
    expect(d.movePhoto).not.toHaveBeenCalled();
    expect(d.update).not.toHaveBeenCalled();
  });

  it('이미 처리한 건은 다시 처리하지 않는다', async () => {
    const d = deps({ update: vi.fn(async () => ({ ok: true as const, changed: 0 })) });

    const outcome = await handleReviewDecide(approve, d);

    // 뒤로가기로 캐시된 목록에서 같은 카드를 다시 누르는 경우입니다.
    // 통과시키면 이미 지도에 올라간 후기가 조용히 내려갑니다.
    expect(outcome.status).toBe(409);
  });

  it('보낸 내용이 모자라면 아무것도 하지 않는다', async () => {
    const d = deps();

    for (const raw of [null, '승인', { id: 'r1' }, { id: 'r1', from: 'pending' }, { decision: 'approve' }]) {
      const outcome = await handleReviewDecide(raw, d);
      expect(outcome.status).toBe(400);
    }
    expect(d.load).not.toHaveBeenCalled();
  });

  it('저장에 실패하면 사유를 감추고 로그에만 남긴다', async () => {
    const log = vi.fn();
    const d = deps({
      update: vi.fn(async () => ({ ok: false as const, detail: 'column "photos" does not exist' })),
      log,
    });

    const outcome = await handleReviewDecide(approve, d);

    expect(outcome.status).toBe(502);
    expect(outcome.body.message).not.toContain('photos');
    expect(log).toHaveBeenCalledWith(expect.stringContaining('does not exist'));
  });
});
