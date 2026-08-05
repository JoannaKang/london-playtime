import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { PlaceEditDraft } from '../shared/placeEdit';
import { CURRENT_PLACE_SCHEMA_VERSION, type Place } from '../shared/place';
import { INITIAL_ATTRIBUTES, INITIAL_CATEGORIES } from '../shared/taxonomy';
import { EditForm } from './EditForm';

const place = (overrides: Partial<Place> = {}): Place => ({
  id: 'scenery',
  schemaVersion: CURRENT_PLACE_SCHEMA_VERSION,
  name: 'Scenery',
  address: '171 Union St, London SE1 0LN, UK',
  location: { lat: 51.50366, lng: -0.0993 },
  categorySlug: 'cafe',
  summary: '테이블 간격이 넓어서 유모차 진입이 쉬워요.',
  attributes: { highChair: false, strollerIndoor: 'folded' },
  tags: [],
  photos: [],
  status: 'approved',
  createdAt: '2026-08-04T07:00:00.000Z',
  updatedAt: '2026-08-04T07:00:00.000Z',
  ...overrides,
});

const setup = (overrides: Partial<Place> = {}) => {
  const onSubmit = vi.fn(async (_draft: PlaceEditDraft) => ({ ok: true as const }));
  const onDone = vi.fn();
  const onCancel = vi.fn();

  render(
    <EditForm
      place={place(overrides)}
      categories={INITIAL_CATEGORIES}
      attributes={INITIAL_ATTRIBUTES}
      onSubmit={onSubmit}
      onCancel={onCancel}
      onDone={onDone}
    />,
  );

  return { onSubmit, onDone, onCancel };
};

/** 라디오 묶음이 여럿이라 어느 질문의 것인지 지정해야 합니다. */
const choose = (question: string, answer: string) =>
  userEvent.click(
    within(screen.getByRole('radiogroup', { name: question })).getByRole('radio', { name: answer }),
  );

describe('EditForm', () => {
  it('지금 값이 미리 골라져 있다', () => {
    setup();

    /*
     * 빈 폼이면 "안 건드림"과 "모름으로 바꿈"을 표현할 방법이 없습니다.
     * 둘 다 빈칸으로 보이니까요.
     */
    const group = screen.getByRole('radiogroup', { name: '하이체어' });
    expect(within(group).getByRole('radio', { name: '없음' })).toBeChecked();
  });

  it('아무것도 안 고치면 보낼 수 없다', () => {
    setup();

    // 서버도 빈 제안을 거절하지만, 눌러보고 나서 거절당하는 것보다 낫습니다.
    expect(screen.getByRole('button', { name: '보내기' })).toBeDisabled();
  });

  it('한 칸을 고치면 그 칸만 보낸다', async () => {
    const { onSubmit } = setup();

    await choose('하이체어', '있음');
    await userEvent.click(screen.getByRole('button', { name: '보내기' }));

    // 안 건드린 칸은 키 자체가 없어야 합니다. 서버에서 그것이 곧
    // "손대지 않았다"입니다.
    expect(onSubmit).toHaveBeenCalledWith({
      placeId: 'scenery',
      categorySlug: 'cafe',
      changes: { highChair: { from: false, to: true } },
    });
  });

  it('본 값을 함께 보낸다', async () => {
    const { onSubmit } = setup();

    await choose('하이체어', '있음');
    await userEvent.click(screen.getByRole('button', { name: '보내기' }));

    /*
     * from이 없으면 폼을 열어둔 사이에 누가 먼저 고쳤을 때 나중 제안이
     * 앞의 것을 조용히 덮어씁니다.
     */
    expect(onSubmit.mock.calls[0][0].changes.highChair.from).toBe(false);
  });

  it('모름으로 되돌릴 수 있다', async () => {
    const { onSubmit } = setup();

    await choose('하이체어', '모름');
    await userEvent.click(screen.getByRole('button', { name: '보내기' }));

    // 키를 빼는 것으로 표현하면 JSON을 지나며 "안 건드림"이 됩니다.
    expect(onSubmit.mock.calls[0][0].changes).toEqual({ highChair: { from: false, to: null } });
  });

  it('되돌리면 다시 보낼 수 없다', async () => {
    setup();

    await choose('하이체어', '있음');
    expect(screen.getByRole('button', { name: '보내기' })).toBeEnabled();

    await choose('하이체어', '없음');

    // 골랐다가 되돌린 흔적을 제안으로 보내면 관리자가 빈 카드를 넘깁니다.
    expect(screen.getByRole('button', { name: '보내기' })).toBeDisabled();
  });

  it('분류를 바꾸면 본 분류와 함께 보낸다', async () => {
    const { onSubmit } = setup();

    await userEvent.click(screen.getByRole('radio', { name: /레스토랑/ }));
    await userEvent.click(screen.getByRole('button', { name: '보내기' }));

    /*
     * categorySlug는 본 것이고 newCategorySlug가 바꾸자는 것입니다. 서버는
     * 앞의 것으로 속성이 쓸 수 있는지 봅니다 -- 뒤의 것을 넣으면 새 분류에서
     * 못 쓰는 속성을 고친 제안이 통째로 거절됩니다.
     */
    expect(onSubmit.mock.calls[0][0]).toMatchObject({
      categorySlug: 'cafe',
      newCategorySlug: 'restaurant',
    });
  });

  it('분류를 안 바꾸면 그 자리를 만들지 않는다', async () => {
    const { onSubmit } = setup();

    await choose('하이체어', '있음');
    await userEvent.click(screen.getByRole('button', { name: '보내기' }));

    expect(onSubmit.mock.calls[0][0]).not.toHaveProperty('newCategorySlug');
  });

  it('보조 속성을 펼친 채로 연다', () => {
    setup();

    /*
     * 고치러 온 사람은 그 한 칸을 찾으러 온 것입니다. 접혀 있으면 못 찾고
     * 나갑니다. 신규 제출과 반대인 지점입니다.
     */
    expect(screen.getByRole('button', { name: '접기' })).toBeInTheDocument();
  });

  it('이 분류에 안 맞는 속성은 건드리지 않는다', async () => {
    const { onSubmit } = setup({ attributes: { highChair: false, freeAdmission: true } });

    // freeAdmission은 카페 화면에 안 그려집니다. 그래도 값은 그대로 있어야
    // 합니다 -- 빠지면 "지워주세요"가 되어 승인하는 순간 조용히 사라집니다.
    expect(screen.queryByText('무료 입장')).not.toBeInTheDocument();

    await choose('하이체어', '있음');
    await userEvent.click(screen.getByRole('button', { name: '보내기' }));

    expect(onSubmit.mock.calls[0][0].changes).toEqual({ highChair: { from: false, to: true } });
  });

  it('보내고 나면 부르는 쪽에 알린다', async () => {
    const { onDone } = setup();

    await choose('하이체어', '있음');
    await userEvent.click(screen.getByRole('button', { name: '보내기' }));

    expect(onDone).toHaveBeenCalled();
  });

  it('실패하면 고친 내용을 지우지 않는다', async () => {
    const onSubmit = vi.fn(async (_draft: PlaceEditDraft) => ({
      ok: false as const,
      message: '보내지 못했어요.',
    }));
    const onDone = vi.fn();
    render(
      <EditForm
        place={place()}
        categories={INITIAL_CATEGORIES}
        attributes={INITIAL_ATTRIBUTES}
        onSubmit={onSubmit}
        onCancel={vi.fn()}
        onDone={onDone}
      />,
    );

    await choose('하이체어', '있음');
    await userEvent.click(screen.getByRole('button', { name: '보내기' }));

    // 다시 채우게 하면 두 번째는 안 합니다.
    expect(await screen.findByRole('alert')).toHaveTextContent('보내지 못했어요.');
    const group = screen.getByRole('radiogroup', { name: '하이체어' });
    expect(within(group).getByRole('radio', { name: '있음' })).toBeChecked();
    expect(screen.getByRole('button', { name: '보내기' })).toBeEnabled();

    /*
     * 완료로 넘어가면 안 됩니다. 부르는 쪽이 폼을 닫고 "고마워요"를 띄우는데,
     * 저장된 것은 아무것도 없습니다. 사용자는 고쳐졌다고 믿고 나갑니다.
     */
    expect(onDone).not.toHaveBeenCalled();
  });

  it('지금은 지도가 안 바뀐다고 미리 말한다', () => {
    setup();

    /*
     * 이 말이 없으면 보낸 뒤 지도를 열어보고 그대로인 걸 보고 실패한 줄
     * 압니다. 그러면 같은 제안을 몇 번씩 보냅니다.
     */
    expect(screen.getByText(/관리자가 확인한 뒤 반영돼요/)).toBeInTheDocument();
  });

  it('그만두면 부르는 쪽에 알린다', async () => {
    const { onCancel } = setup();

    await userEvent.click(screen.getByRole('button', { name: '그만두기' }));

    expect(onCancel).toHaveBeenCalled();
  });
});
