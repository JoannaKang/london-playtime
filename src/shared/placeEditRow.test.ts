import { toEdit, toEdits } from './placeEditRow';

const row = (overrides: Record<string, unknown> = {}) => ({
  id: 'e1',
  place_id: 'scenery',
  changes: { highChair: { from: false, to: true } },
  category_slug: null,
  closed: false,
  note: null,
  status: 'pending',
  created_at: '2026-08-06T09:00:00.000Z',
  places: {
    name: 'Scenery',
    category_slug: 'cafe',
    attributes: { highChair: false, strollerIndoor: 'folded' },
  },
  ...overrides,
});

describe('toEdit', () => {
  it('행을 화면이 쓰는 모양으로 바꾼다', () => {
    const edit = toEdit(row());

    expect(edit).toMatchObject({
      id: 'e1',
      placeId: 'scenery',
      changes: { highChair: { from: false, to: true } },
      closed: false,
      status: 'pending',
    });
  });

  it('지금 값을 함께 담는다', () => {
    const edit = toEdit(row());

    /*
     * 카드는 셋을 나란히 보여줍니다 -- 본 값, 바꾸자, 지금 값. 앞의 둘은
     * 제안에 있지만 지금 값은 장소를 읽어야 압니다. 없으면 "그새 누가 먼저
     * 고쳤다"를 알아볼 수 없습니다.
     */
    expect(edit?.place).toEqual({
      name: 'Scenery',
      categorySlug: 'cafe',
      attributes: { highChair: false, strollerIndoor: 'folded' },
    });
  });

  it('지금 분류를 모르면 줄에서 뺀다', () => {
    // 어느 속성을 쓸 수 있는지가 분류에 달려 있어서, 모르면 표를 그릴 수
    // 없습니다. 무엇이 바뀌는지 못 보여주는 카드를 그리느니 빼는 편이 낫습니다.
    expect(toEdit(row({ places: { name: 'Scenery', attributes: {} } }))).toBeNull();
    expect(toEdit(row({ places: null }))).toBeNull();
  });

  it('장소 이름이 없어도 판정할 것은 남는다', () => {
    const edit = toEdit(row({ places: { category_slug: 'cafe', attributes: {} } }));

    expect(edit).not.toBeNull();
    expect(edit?.place).not.toHaveProperty('name');
  });

  it('모르는 상태는 통과시키지 않는다', () => {
    // 판정된 제안이 안 된 것처럼 다뤄지면 두 번 반영됩니다.
    expect(toEdit(row({ status: 'maybe' }))).toBeNull();
    expect(toEdit(row({ status: undefined }))).toBeNull();
  });

  it('모름으로 되돌리자는 제안을 살린다', () => {
    const edit = toEdit(row({ changes: { highChair: { from: true, to: null } } }));

    // to가 null인 것과 키가 아예 없는 것은 다릅니다. 앞은 "지워주세요"고
    // 뒤는 "안 건드렸다"입니다.
    expect(edit?.changes).toEqual({ highChair: { from: true, to: null } });
  });

  it('from이나 to가 없는 줄만 빼고 나머지는 남긴다', () => {
    const edit = toEdit(
      row({
        changes: {
          highChair: { from: false, to: true },
          망가진: { to: true },
        },
      }),
    );

    /*
     * 여기서는 통째로 버리지 않습니다. 서버가 받을 때 이미 통째로 걸렀고,
     * 지금 이상한 것이 섞여 있다면 저장된 뒤에 정의가 바뀐 경우입니다.
     * 그 한 줄 때문에 성한 제안까지 판정할 수 없게 되면 안 됩니다.
     */
    expect(edit?.changes).toEqual({ highChair: { from: false, to: true } });
  });

  it('아무것도 안 바뀌는 제안은 줄에 세우지 않는다', () => {
    // 관리자가 빈 카드를 넘기는 일은 없어야 합니다.
    expect(toEdit(row({ changes: {} }))).toBeNull();
  });

  it('분류만 바꾸자는 제안도 줄에 선다', () => {
    const edit = toEdit(row({ changes: {}, category_slug: 'restaurant' }));

    expect(edit?.newCategorySlug).toBe('restaurant');
  });

  it('확인만 한 제출도 줄에 선다', () => {
    const edit = toEdit(row({ changes: {}, confirmed: true }));

    /*
     * 바꾸는 것이 없다고 빈 제안으로 보면 안 됩니다. 여기서 버려지면
     * "가봤는데 다 맞아요"가 관리자 줄에 아예 안 서고, 기능이 마지막
     * 단계에서 조용히 죽습니다.
     */
    expect(edit).not.toBeNull();
    expect(edit?.confirmed).toBe(true);
  });

  it('보통 제안에는 확인 표시가 붙지 않는다', () => {
    expect(toEdit(row())?.confirmed).toBe(false);
  });

  it('폐업 신고도 줄에 선다', () => {
    const edit = toEdit(
      row({ changes: {}, closed: true, note: '지난주에 임대 안내문이 붙어 있었어요.' }),
    );

    expect(edit).toMatchObject({
      closed: true,
      note: '지난주에 임대 안내문이 붙어 있었어요.',
    });
  });

  it('안 바꾼 분류는 자리를 만들지 않는다', () => {
    const edit = toEdit(row());

    // undefined를 넣으면 없는 것과 구분되지 않습니다.
    expect(edit).not.toHaveProperty('newCategorySlug');
    expect(edit).not.toHaveProperty('note');
  });

  it('읽을 수 없는 값은 모름으로 본다', () => {
    const edit = toEdit(
      row({
        changes: { highChair: { from: { 이상한: '묶음' }, to: true } },
        places: { category_slug: 'cafe', attributes: { highChair: ['섞인', 1] } },
      }),
    );

    expect(edit?.changes.highChair.from).toBeNull();
    expect(edit?.place.attributes).toEqual({});
  });

  it('묶음이 아닌 것은 읽지 않는다', () => {
    for (const raw of [null, 'text', 42, undefined]) {
      expect(toEdit(raw)).toBeNull();
    }
  });
});

describe('toEdits', () => {
  it('모양이 어긋난 것만 빠진다', () => {
    const edits = toEdits([row(), row({ id: '' }), row({ id: 'e2' })]);

    expect(edits.map((edit) => edit.id)).toEqual(['e1', 'e2']);
  });

  it('배열이 아니면 빈 줄이다', () => {
    expect(toEdits({ 이상한: '응답' })).toEqual([]);
  });

  it('링크만 있는 제안도 줄에 세운다', () => {
    // 데이터베이스 제약과 서버 검사가 이 모양을 허용합니다. 여기서만
    // 버리면 저장은 됐는데 관리자에게 안 보이는 상태가 됩니다.
    const edit = toEdit({
      id: 'e1',
      place_id: 'p1',
      changes: {},
      category_slug: null,
      closed: false,
      confirmed: false,
      link: 'https://www.instagram.com/reel/Abc/',
      status: 'pending',
      created_at: '2026-08-06T09:00:00.000Z',
      places: { name: 'Kew', category_slug: 'park', attributes: {} },
    });

    expect(edit?.link).toBe('https://www.instagram.com/reel/Abc/');
  });

  it('정말 아무것도 없는 제안은 여전히 버린다', () => {
    expect(
      toEdit({
        id: 'e1',
        place_id: 'p1',
        changes: {},
        category_slug: null,
        closed: false,
        confirmed: false,
        status: 'pending',
        created_at: '2026-08-06T09:00:00.000Z',
        places: { name: 'Kew', category_slug: 'park', attributes: {} },
      }),
    ).toBeNull();
  });
});
