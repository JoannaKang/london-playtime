import { CURRENT_PLACE_SCHEMA_VERSION } from '../shared/place';
import type { PlaceRecord } from '../shared/placeRow';
import type { QueuedEdit } from '../shared/placeEditRow';
import type { QueuedReview } from '../shared/review';
import { editRows, placeRows, reviewRows } from './reviewedRows';

const place = (overrides: Partial<PlaceRecord> = {}): PlaceRecord => ({
  id: 'p1',
  schemaVersion: CURRENT_PLACE_SCHEMA_VERSION,
  name: 'London Fields Playground',
  address: '10 London Fields, London',
  location: { lat: 51.54, lng: -0.06 },
  categorySlug: 'playground',
  summary: '그늘이 많아요',
  attributes: {},
  tags: [],
  photos: [],
  status: 'approved',
  createdAt: '2026-07-01T00:00:00.000Z',
  updatedAt: '2026-08-01T00:00:00.000Z',
  reviewedAt: '2026-08-01T00:00:00.000Z',
  ...overrides,
});

const review = (overrides: Partial<QueuedReview> = {}): QueuedReview => ({
  id: 'r1',
  placeId: 'p1',
  body: '주말 오후에 갔는데 그늘이 넉넉했어요',
  photos: [],
  photoUrls: [],
  status: 'approved',
  createdAt: '2026-07-01T00:00:00.000Z',
  reviewedAt: '2026-08-01T00:00:00.000Z',
  ...overrides,
});

const edit = (overrides: Partial<QueuedEdit> = {}): QueuedEdit => ({
  id: 'e1',
  placeId: 'p1',
  place: { name: 'London Fields Playground', categorySlug: 'playground', attributes: {} },
  changes: {},
  closed: false,
  confirmed: true,
  status: 'approved',
  createdAt: '2026-07-01T00:00:00.000Z',
  reviewedAt: '2026-08-01T00:00:00.000Z',
  ...overrides,
});

describe('placeRows', () => {
  it('올린 것과 내린 것을 다르게 말한다', () => {
    const [up, down] = placeRows(
      [place({ id: 'a', status: 'approved' }), place({ id: 'b', status: 'rejected' })],
      vi.fn(),
    );

    expect(up.outcome).toBe('올렸어요');
    expect(down.outcome).toBe('내렸어요');
  });

  it('내린 사유를 한국어로 붙인다', () => {
    const [row] = placeRows([place({ status: 'rejected', reviewNote: 'retired' })], vi.fn());

    // 저장된 값은 retired라는 코드입니다. 훑는 사람이 매번 머릿속에서
    // 번역하게 두지 않습니다.
    expect(row.outcome).toBe('내렸어요 · 문 닫음');
  });

  it('모르는 사유 코드는 결과만 말한다', () => {
    const [row] = placeRows([place({ status: 'rejected', reviewNote: 'weird' })], vi.fn());

    // 코드값을 그대로 보여주느니 아무 말도 안 하는 편이 낫습니다.
    expect(row.outcome).toBe('내렸어요');
    expect(row.outcome).not.toContain('weird');
  });

  it('언제 처리했는지 모르면 자리를 비운다', () => {
    const [row] = placeRows([place({ reviewedAt: undefined })], vi.fn());

    // 지어내지 않습니다. 없는 키와 오늘 날짜는 다릅니다.
    expect('when' in row).toBe(false);
  });

  it('되돌리기가 그 장소를 그대로 넘긴다', () => {
    const onUndo = vi.fn();
    const target = place({ id: 'b' });
    const rows = placeRows([place({ id: 'a' }), target], onUndo);

    rows[1].onUndo?.();

    // 줄 순서가 아니라 장소 자체를 넘깁니다. 목록이 그새 바뀌어도
    // 되돌리는 대상이 어긋나지 않습니다.
    expect(onUndo).toHaveBeenCalledWith(target);
  });

  it('장소는 이름과 아이디를 그대로 싣는다', () => {
    const [row] = placeRows([place()], vi.fn());

    expect(row).toMatchObject({
      id: 'p1',
      title: 'London Fields Playground',
      when: '2026-08-01T00:00:00.000Z',
    });
  });
});

describe('reviewRows', () => {
  it('어느 장소의 후기인지로 알아보게 한다', () => {
    const [row] = reviewRows([review({ placeName: 'Hackney City Farm' })], vi.fn());

    expect(row.title).toBe('Hackney City Farm');
  });

  it('장소 이름을 모르면 글 첫머리로 알아본다', () => {
    const [row] = reviewRows([review({ placeName: undefined })], vi.fn());

    // 빈 줄을 그리면 무엇을 처리했는지 알 수 없습니다.
    expect(row.title).toBe('주말 오후에 갔는데 그늘이 넉넉했어요');
  });

  it('같은 코드라도 후기의 뜻으로 읽는다', () => {
    const [row] = reviewRows([review({ status: 'rejected', reviewNote: 'thin' })], vi.fn());
    const [other] = placeRows([place({ status: 'rejected', reviewNote: 'thin' })], vi.fn());

    // thin은 장소에서 "정보가 부족함"이지만 후기에서는 "내용이 없음"입니다.
    expect(row.outcome).toBe('내렸어요 · 내용이 없음');
    expect(other.outcome).toBe('내렸어요 · 정보가 부족함');
  });

  it('되돌리기가 그 후기를 그대로 넘긴다', () => {
    const onUndo = vi.fn();
    const target = review();
    const [row] = reviewRows([target], onUndo);

    row.onUndo?.();

    expect(onUndo).toHaveBeenCalledWith(target);
  });
});

describe('editRows', () => {
  it('정정에는 되돌리기를 두지 않는다', () => {
    const [row] = editRows([edit()]);

    /*
     * 승인이 이미 장소를 고친 뒤라 되돌리려면 예전 값을 되써야 하는데,
     * 그 사이 또 누가 고쳤는지 알 수 없습니다.
     */
    expect(row.onUndo).toBeUndefined();
  });

  it('무엇을 고친 제안이었는지 장소 이름으로 알아본다', () => {
    const [row] = editRows([edit()]);

    expect(row).toMatchObject({ id: 'e1', title: 'London Fields Playground' });
  });

  it('장소 이름이 없으면 아이디라도 보여준다', () => {
    const [row] = editRows([
      edit({ place: { categorySlug: 'playground', attributes: {} }, placeId: 'p9' }),
    ]);

    // 빈 줄보다는 낫습니다. 장소가 사라진 뒤라도 무엇이었는지 찾아갈 수 있습니다.
    expect(row.title).toBe('p9');
  });

  it('거절 사유를 정정의 뜻으로 읽는다', () => {
    const [row] = editRows([edit({ status: 'rejected', reviewNote: 'stale' })]);

    expect(row.outcome).toBe('내렸어요 · 그새 바뀜');
  });
});

describe('placeRows 지도에서 내리기', () => {
  it('올라간 장소에만 내리기를 붙인다', () => {
    const onRetire = vi.fn();
    const [row] = placeRows([place({ status: 'approved' })], vi.fn(), onRetire);

    row.onRetire?.();
    expect(onRetire).toHaveBeenCalledWith(expect.objectContaining({ id: 'p1' }));
  });

  it('이미 내려간 장소에는 내리기를 두지 않는다', () => {
    const [row] = placeRows(
      [place({ status: 'rejected', reviewNote: 'retired' })],
      vi.fn(),
      vi.fn(),
    );

    // 눌러도 아무 일이 없거나 서버가 "네가 본 상태가 아니다"로 답합니다.
    // 둘 다 무엇이 잘못됐는지 알 수 없는 답입니다.
    expect(row.onRetire).toBeUndefined();
  });

  it('내리기를 안 넘기면 그 자리를 만들지 않는다', () => {
    // 후기와 정정 목록은 이 인자를 안 넘깁니다.
    const [row] = placeRows([place({ status: 'approved' })], vi.fn());

    expect(row.onRetire).toBeUndefined();
    expect(row.onUndo).toBeDefined();
  });
});
