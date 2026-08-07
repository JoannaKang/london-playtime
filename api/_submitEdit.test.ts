import { handleSubmitEdit, type EditRow } from './_submitEdit';

const deps = () => ({
  insert: vi.fn(async (_row: EditRow) => ({ ok: true as const })),
  log: vi.fn(),
});

/** 카페에 쓸 수 있는 속성입니다(INITIAL_ATTRIBUTES의 strollerIndoor). */
const draft = (overrides: Record<string, unknown> = {}) => ({
  placeId: 'scenery',
  categorySlug: 'cafe',
  changes: { strollerIndoor: { from: 'folded', to: 'welcome' } },
  ...overrides,
});

describe('handleSubmitEdit', () => {
  it('제안을 승인 대기로 저장한다', async () => {
    const d = deps();

    const outcome = await handleSubmitEdit(draft(), d);

    expect(outcome.status).toBe(201);
    // status를 보내는 자리를 아예 만들지 않습니다. DB 기본값이 pending입니다.
    expect(d.insert).toHaveBeenCalledWith({
      place_id: 'scenery',
      changes: { strollerIndoor: { from: 'folded', to: 'welcome' } },
      category_slug: null,
      closed: false,
      confirmed: false,
      note: null,
      link: null,
      lat: null,
      lng: null,
    });
  });

  it('status를 보내도 저장하는 값에 들어가지 않는다', async () => {
    const d = deps();

    await handleSubmitEdit(draft({ status: 'approved' }), d);

    // 승인 여부는 서버가 정합니다. 이 길이 열려 있으면 누구나 자기 제안을
    // 승인된 것으로 만들 수 있습니다.
    expect(d.insert.mock.calls[0][0]).not.toHaveProperty('status');
  });

  it('어느 장소인지 모르면 받지 않는다', async () => {
    const d = deps();

    const outcome = await handleSubmitEdit(draft({ placeId: '  ' }), d);

    expect(outcome.status).toBe(400);
    expect(d.insert).not.toHaveBeenCalled();
  });

  it('본 카테고리를 모르면 받지 않는다', async () => {
    const d = deps();

    /*
     * 전체 공통 속성으로 확인합니다.
     *
     * 카테고리 전용 속성(strollerIndoor)으로 시험하면 카테고리 검사를 통째로
     * 지워도 통과합니다 -- 속성 쪽 검사가 대신 걸러주기 때문입니다. 그러면
     * 이 테스트는 있으나 마나입니다. changingTable은 categorySlugs가 비어
     * 있어 어느 카테고리에서나 통과하므로, 여기를 지나면 정말로 카테고리를
     * 아무도 안 본 것입니다.
     */
    const outcome = await handleSubmitEdit(
      draft({ categorySlug: 'nowhere', changes: { changingTable: { from: null, to: true } } }),
      d,
    );

    expect(outcome.status).toBe(400);
    expect(d.insert).not.toHaveBeenCalled();
  });

  it('정의에 없는 속성은 받지 않는다', async () => {
    const d = deps();

    const outcome = await handleSubmitEdit(
      draft({ changes: { 뒷문비밀번호: { from: null, to: '1234' } } }),
      d,
    );

    expect(outcome.status).toBe(400);
    expect(d.insert).not.toHaveBeenCalled();
  });

  it('성한 것과 이상한 것이 섞이면 통째로 거절한다', async () => {
    const d = deps();

    const outcome = await handleSubmitEdit(
      draft({
        changes: {
          changingTable: { from: null, to: true },
          뒷문비밀번호: { from: null, to: '1234' },
        },
      }),
      d,
    );

    /*
     * 이상한 것만 조용히 빼고 나머지를 저장하면 안 됩니다. 보낸 사람은 두
     * 칸을 고쳤는데 한 칸만 올라가고, 그 사실을 알 방법이 없습니다. 사진을
     * 다룰 때와 같은 규칙입니다(_submitReview의 readPhotos).
     */
    expect(outcome.status).toBe(400);
    expect(d.insert).not.toHaveBeenCalled();
  });

  it('이 카테고리에 못 쓰는 속성은 받지 않는다', async () => {
    const d = deps();

    // strollerIndoor는 restaurant·cafe 전용입니다. 공원에 붙일 수 없습니다.
    const outcome = await handleSubmitEdit(draft({ categorySlug: 'park' }), d);

    expect(outcome.status).toBe(400);
    expect(d.insert).not.toHaveBeenCalled();
  });

  it('from이나 to가 아예 없으면 받지 않는다', async () => {
    const d = deps();

    /*
     * 키가 없는 것과 null은 다릅니다. null은 "모름으로 되돌려주세요"라는
     * 값이고, 없는 것은 무슨 뜻인지 알 수 없습니다. 짐작해서 채우면 그
     * 짐작이 그대로 저장됩니다.
     */
    const outcome = await handleSubmitEdit(
      draft({ changes: { changingTable: { to: true } } }),
      d,
    );

    expect(outcome.status).toBe(400);
    expect(d.insert).not.toHaveBeenCalled();
  });

  it('모름으로 되돌리자는 제안은 받는다', async () => {
    const d = deps();

    await handleSubmitEdit(
      draft({ changes: { strollerIndoor: { from: 'welcome', to: null } } }),
      d,
    );

    // to가 null이면 그 키를 지우자는 뜻입니다. 값이 없는 것과 구분됩니다.
    expect(d.insert.mock.calls[0][0].changes).toEqual({
      strollerIndoor: { from: 'welcome', to: null },
    });
  });

  it('본 값과 같은 제안은 조용히 버린다', async () => {
    const d = deps();

    const outcome = await handleSubmitEdit(
      draft({
        changes: {
          strollerIndoor: { from: 'welcome', to: 'welcome' },
          highChair: { from: null, to: true },
        },
      }),
      d,
    );

    // 폼에서 골랐다가 되돌린 흔적입니다. 그대로 두면 관리자 카드에
    // "유모차 반입: 안까지 가능 → 안까지 가능"이라는 빈 줄이 뜹니다.
    expect(outcome.status).toBe(201);
    expect(d.insert.mock.calls[0][0].changes).toEqual({ highChair: { from: null, to: true } });
  });

  it('아무것도 안 바뀐 제안은 받지 않는다', async () => {
    const d = deps();

    const outcome = await handleSubmitEdit(
      draft({ changes: { strollerIndoor: { from: 'welcome', to: 'welcome' } } }),
      d,
    );

    // 버리고 나니 남은 게 없는 경우입니다. 관리자가 빈 카드를 넘기게 됩니다.
    expect(outcome.status).toBe(400);
    expect(d.insert).not.toHaveBeenCalled();
  });

  it('카테고리를 바꾸자는 제안을 받는다', async () => {
    const d = deps();

    await handleSubmitEdit(draft({ changes: {}, newCategorySlug: 'restaurant' }), d);

    expect(d.insert.mock.calls[0][0].category_slug).toBe('restaurant');
  });

  it('지금과 같은 카테고리는 제안이 아니다', async () => {
    const d = deps();

    const outcome = await handleSubmitEdit(draft({ changes: {}, newCategorySlug: 'cafe' }), d);

    // 골랐다가 되돌린 흔적입니다. 남은 게 없으니 빈 제안입니다.
    expect(outcome.status).toBe(400);
    expect(d.insert).not.toHaveBeenCalled();
  });

  it('없는 카테고리로는 바꿀 수 없다', async () => {
    const d = deps();

    const outcome = await handleSubmitEdit(draft({ newCategorySlug: '술집' }), d);

    expect(outcome.status).toBe(400);
    expect(d.insert).not.toHaveBeenCalled();
  });

  it('아무것도 안 바꾼 확인을 받는다', async () => {
    const d = deps();

    const outcome = await handleSubmitEdit(draft({ changes: {}, confirmed: true }), d);

    /*
     * "가봤는데 다 맞아요"는 버려지면 안 되는 정보입니다. 마지막 확인
     * 시각을 새로 고칠 수 있는 유일한 근거이기 때문입니다.
     */
    expect(outcome.status).toBe(201);
    expect(d.insert.mock.calls[0][0]).toMatchObject({ confirmed: true, changes: {} });
  });

  it('확인에는 글을 요구하지 않는다', async () => {
    const d = deps();

    const outcome = await handleSubmitEdit(draft({ changes: {}, confirmed: true }), d);

    // 다 맞다고 말하는 데 문장을 쓰라고 하면 아무도 안 합니다.
    expect(outcome.status).toBe(201);
    expect(d.insert.mock.calls[0][0].note).toBeNull();
  });

  it('폐업 신고에는 확인을 붙이지 않는다', async () => {
    const d = deps();

    await handleSubmitEdit(
      draft({
        changes: {},
        closed: true,
        confirmed: true,
        note: '지난주에 갔더니 임대 안내문이 붙어 있었어요.',
      }),
      d,
    );

    /*
     * "문 닫았어요"와 "다 맞아요"는 같이 설 수 없는 말입니다. 한 행에 담으면
     * 관리자 카드가 무엇을 판정하는 중인지 두 갈래로 물어야 합니다.
     */
    expect(d.insert.mock.calls[0][0]).toMatchObject({ closed: true, confirmed: false });
  });

  it('폐업 신고는 근거를 요구한다', async () => {
    const d = deps();

    const outcome = await handleSubmitEdit(draft({ changes: {}, closed: true }), d);

    // 승인하면 지도에서 내려갑니다. 되돌리기 비싼 판정이라 근거 없이 받으면
    // 안 됩니다.
    expect(outcome.status).toBe(400);
    expect(outcome.body.message).toContain('한 줄 적어주세요');
    expect(d.insert).not.toHaveBeenCalled();
  });

  it('근거가 있으면 폐업 신고를 받는다', async () => {
    const d = deps();

    await handleSubmitEdit(
      draft({ changes: {}, closed: true, note: '지난주에 갔더니 임대 안내문이 붙어 있었어요.' }),
      d,
    );

    expect(d.insert.mock.calls[0][0]).toMatchObject({
      closed: true,
      note: '지난주에 갔더니 임대 안내문이 붙어 있었어요.',
    });
  });

  it('속성만 고칠 때는 글을 요구하지 않는다', async () => {
    const d = deps();

    const outcome = await handleSubmitEdit(draft(), d);

    // 체크 하나 고치는 데 문장을 쓰라고 하면 아무도 정정하지 않습니다.
    expect(outcome.status).toBe(201);
  });

  /*
   * 핀만 옮기자는 제안.
   *
   * 지금까지 정정으로 고칠 수 있는 것이 분류·속성·링크뿐이라, 좌표가 틀린
   * 장소는 앱 안에서 아무도 못 고쳤습니다. 삭제 후 재등록이 설계였는데
   * 삭제 경로가 없고, 있었어도 그 장소의 후기가 함께 사라집니다.
   */
  it('핀 자리만 옮기자는 제안도 받는다', async () => {
    const d = deps();

    const outcome = await handleSubmitEdit(
      draft({ changes: {}, location: { lat: 51.5052, lng: -0.0196 } }),
      d,
    );

    expect(outcome.status).toBe(201);
    expect(d.insert.mock.calls[0][0]).toMatchObject({ lat: 51.5052, lng: -0.0196 });
  });

  it('런던 밖으로 옮기자는 제안은 받지 않는다', async () => {
    const d = deps();

    // 익명 제출이라 폼을 거치지 않고 바로 오는 길이 늘 열려 있습니다.
    // 등록 경로가 validateDraft에서 받는 것과 같은 검사를 여기서도 받습니다.
    const outcome = await handleSubmitEdit(draft({ location: { lat: 48.8566, lng: 2.3522 } }), d);

    expect(outcome.status).toBe(400);
    expect(d.insert).not.toHaveBeenCalled();
  });

  it('좌표가 숫자가 아니면 받지 않는다', async () => {
    const d = deps();

    const outcome = await handleSubmitEdit(draft({ location: { lat: '51.5', lng: -0.1 } }), d);

    expect(outcome.status).toBe(400);
    expect(d.insert).not.toHaveBeenCalled();
  });

  it('위도만 보내면 받지 않는다', async () => {
    const d = deps();

    // 위경도는 짝으로만 움직입니다. 하나만 채워지는 길을 두면 언젠가
    // 위도만 바뀐 장소가 생기는데, 그건 정정이 아니라 사고입니다.
    const outcome = await handleSubmitEdit(draft({ location: { lat: 51.5052 } }), d);

    expect(outcome.status).toBe(400);
    expect(d.insert).not.toHaveBeenCalled();
  });

  it('글에 링크는 넣을 수 없다', async () => {
    const d = deps();

    const outcome = await handleSubmitEdit(draft({ note: '자세한 건 http://spam.example 참고' }), d);

    expect(outcome.status).toBe(400);
    expect(d.insert).not.toHaveBeenCalled();
  });

  it('저장에 실패하면 이유를 사용자에게 말하지 않는다', async () => {
    const d = {
      insert: vi.fn(async () => ({ ok: false as const, detail: 'violates foreign key place_id' })),
      log: vi.fn(),
    };

    const outcome = await handleSubmitEdit(draft(), d);

    /*
     * 없는 장소에 보낸 경우도 여기로 옵니다. 그 사실을 알려주면 어떤 id가
     * 있는지 하나씩 떠볼 수 있는 창구가 됩니다.
     */
    expect(outcome.status).toBe(502);
    expect(outcome.body.message).not.toContain('place_id');
    expect(d.log).toHaveBeenCalledWith('violates foreign key place_id');
  });

  it('묶음이 아닌 것은 읽지 않는다', async () => {
    const d = deps();

    for (const raw of [null, 'text', 42, [], { placeId: 'a', categorySlug: 'cafe' }]) {
      expect((await handleSubmitEdit(raw, d)).status).toBe(400);
    }
    expect(d.insert).not.toHaveBeenCalled();
  });
});
