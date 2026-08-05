import { handleSubmitReview, type ReviewRow } from './_submitReview';

const good = {
  placeId: 'london-fields',
  body: '물놀이터는 6월 첫 주부터 열었어요. 수건 꼭 챙기세요.',
};

const accepting = () => vi.fn(async (_row: ReviewRow) => ({ ok: true as const }));

describe('handleSubmitReview', () => {
  it('제대로 된 후기를 저장하고 보냈다고 답한다', async () => {
    const insert = accepting();

    const outcome = await handleSubmitReview(good, { insert });

    expect(outcome.status).toBe(201);
    expect(insert).toHaveBeenCalledWith({
      place_id: 'london-fields',
      body: good.body,
      photos: [],
    });
  });

  it('상태를 클라이언트가 정할 수 없다', async () => {
    const insert = accepting();

    await handleSubmitReview({ ...good, status: 'approved' }, { insert });

    // 보낼 수 있게 두면 언젠가 보냅니다. 저장하는 모양에 그 자리가 없어야 합니다.
    expect(insert.mock.calls[0][0]).toEqual({
      place_id: 'london-fields',
      body: good.body,
      photos: [],
    });
    expect(insert.mock.calls[0][0]).not.toHaveProperty('status');
  });

  it('앞뒤 공백을 털어서 저장한다', async () => {
    const insert = accepting();

    await handleSubmitReview({ placeId: '  london-fields  ', body: `  ${good.body}  ` }, { insert });

    // 검사한 값과 저장하는 값이 달라지면 안 됩니다.
    expect(insert.mock.calls[0][0]).toEqual({
      place_id: 'london-fields',
      body: good.body,
      photos: [],
    });
  });

  it('보낸 것이 묶음이 아니면 읽지 못했다고 답한다', async () => {
    const insert = accepting();

    for (const raw of [null, '후기', ['후기'], 42]) {
      const outcome = await handleSubmitReview(raw, { insert });
      expect(outcome.status).toBe(400);
    }
    expect(insert).not.toHaveBeenCalled();
  });

  it('어느 장소인지 없으면 거절한다', async () => {
    const insert = accepting();

    const outcome = await handleSubmitReview({ body: good.body }, { insert });

    expect(outcome.status).toBe(400);
    expect(outcome.body.message).toContain('어느 장소');
    expect(insert).not.toHaveBeenCalled();
  });

  it('본문이 없거나 짧으면 각각 다르게 말한다', async () => {
    const insert = accepting();

    const empty = await handleSubmitReview({ ...good, body: '   ' }, { insert });
    const short = await handleSubmitReview({ ...good, body: '좋아요' }, { insert });

    // 아무것도 안 쓴 사람과 "좋아요"만 쓴 사람에게 할 말이 다릅니다.
    expect(empty.body.message).not.toBe(short.body.message);
    expect(short.body.message).toContain('조금만 더');
    expect(insert).not.toHaveBeenCalled();
  });

  it('너무 길면 몇 자까지인지 알려준다', async () => {
    const insert = accepting();

    const outcome = await handleSubmitReview({ ...good, body: '가'.repeat(301) }, { insert });

    expect(outcome.status).toBe(400);
    expect(outcome.body.message).toContain('300');
  });

  it('링크가 들어가면 후기라는 이름으로 거절한다', async () => {
    const insert = accepting();

    const outcome = await handleSubmitReview(
      { ...good, body: '예약은 www.mycafe.co.uk 에서 하세요 아주 좋아요' },
      { insert },
    );

    // 사용자는 자기가 지금 쓰고 있는 것의 이름으로 들어야 합니다.
    expect(outcome.body.message).toContain('후기');
    expect(insert).not.toHaveBeenCalled();
  });

  it('저장에 실패하면 사유를 감추고 로그에만 남긴다', async () => {
    const log = vi.fn();
    const insert = vi.fn(async () => ({
      ok: false as const,
      detail: 'insert or update on table "place_reviews" violates foreign key constraint',
    }));

    const outcome = await handleSubmitReview(good, { insert, log });

    // 컬럼 이름과 제약 조건 이름이 나가면 데이터베이스 구조를 알려주는 셈이고,
    // 없는 장소에 보낸 사실을 알려주면 id를 하나씩 떠볼 수 있는 창구가 됩니다.
    expect(outcome.status).toBe(502);
    expect(outcome.body.message).not.toContain('foreign key');
    expect(outcome.body.message).not.toContain('place_reviews');
    expect(log).toHaveBeenCalledWith(expect.stringContaining('foreign key'));
  });

  it('로그를 안 넘겨도 죽지 않는다', async () => {
    const insert = vi.fn(async () => ({ ok: false as const, detail: '무언가 잘못됨' }));

    // 로그는 부르는 쪽의 선택입니다. 없다고 처리 자체가 멈추면 안 됩니다.
    await expect(handleSubmitReview(good, { insert })).resolves.toMatchObject({ status: 502 });
  });
});

const photo = (path = '2026-08/0189bd6e-4c2a-47f1-9a3e-1d5b7c9e2f40.jpg') => ({
  path,
  width: 1600,
  height: 1200,
});

describe('handleSubmitReview 사진', () => {
  it('사진 두 장까지 함께 저장한다', async () => {
    const insert = accepting();
    const second = '2026-08/11111111-2222-3333-4444-555555555555.jpg';

    await handleSubmitReview({ ...good, photos: [photo(), photo(second)] }, { insert });

    expect(insert.mock.calls[0][0].photos).toEqual([photo(), photo(second)]);
  });

  it('세 장부터는 거절한다', async () => {
    const insert = accepting();

    const outcome = await handleSubmitReview(
      { ...good, photos: [photo(), photo(), photo()] },
      { insert },
    );

    expect(outcome.status).toBe(400);
    expect(insert).not.toHaveBeenCalled();
  });

  it('우리가 내주지 않은 경로를 거절한다', async () => {
    const insert = accepting();

    /*
     * 검사하지 않으면 남이 올린 대기 사진의 경로나 다른 버킷의 파일을 자기
     * 후기에 붙일 수 있습니다.
     */
    for (const path of [
      '../place-photos/남의사진.jpg',
      '2026-08/abc.jpg',
      'https://다른곳/사진.jpg',
      '2026-08/0189bd6e-4c2a-47f1-9a3e-1d5b7c9e2f40.png',
    ]) {
      const outcome = await handleSubmitReview({ ...good, photos: [{ path }] }, { insert });
      expect(outcome.status, path).toBe(400);
    }
    expect(insert).not.toHaveBeenCalled();
  });

  it('이상한 것만 조용히 빼지 않는다', async () => {
    const insert = accepting();

    const outcome = await handleSubmitReview(
      { ...good, photos: [photo(), { path: '엉뚱한 값' }] },
      { insert },
    );

    /*
     * 두 장을 붙였는데 한 장만 올라가면 무엇이 빠졌는지 알 수 없고, 알았을
     * 때는 이미 보낸 뒤입니다.
     */
    expect(outcome.status).toBe(400);
    expect(insert).not.toHaveBeenCalled();
  });

  it('크기를 모르는 사진도 받는다', async () => {
    const insert = accepting();

    await handleSubmitReview(
      { ...good, photos: [{ path: photo().path, width: 0, height: 'x' }] },
      { insert },
    );

    // 틀린 값으로 자리를 잡느니 안 잡는 편이 낫습니다.
    expect(insert.mock.calls[0][0].photos).toEqual([{ path: photo().path }]);
  });

  it('사진 칸이 없으면 빈 목록으로 본다', async () => {
    const insert = accepting();

    await handleSubmitReview(good, { insert });

    // 사진 없이 글만 쓰는 길은 열려 있습니다.
    expect(insert.mock.calls[0][0].photos).toEqual([]);
  });

  it('사진 칸이 배열이 아니면 거절한다', async () => {
    const insert = accepting();

    const outcome = await handleSubmitReview({ ...good, photos: '사진' }, { insert });

    expect(outcome.status).toBe(400);
    expect(insert).not.toHaveBeenCalled();
  });
});
