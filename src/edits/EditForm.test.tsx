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

/**
 * 지도 대역.
 *
 * 실제 지도는 여기서 그릴 수 없습니다(SDK도 없고 jsdom에는 레이아웃도
 * 없습니다). 대신 좌표를 올려보내는 버튼 하나를 세워, 폼이 그 값을 받아
 * 무엇을 보내는지만 봅니다. 지도가 좌표를 어떻게 만드는지는 PinPicker의 몫입니다.
 */
const mapStub = (to: { lat: number; lng: number }) =>
  function renderMap({ onChange }: { onChange: (location: { lat: number; lng: number }) => void }) {
    return (
      <button type="button" onClick={() => onChange(to)}>
        지도에서 옮기기
      </button>
    );
  };

const setup = (
  overrides: Partial<Place> = {},
  renderMap?: (props: {
    center: { lat: number; lng: number } | null;
    onChange: (location: { lat: number; lng: number }) => void;
  }) => React.ReactNode,
) => {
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
      renderMap={renderMap}
    />,
  );

  return { onSubmit, onDone, onCancel };
};

/** 라디오 묶음이 여럿이라 어느 질문의 것인지 지정해야 합니다. */
const choose = (question: string, answer: string) =>
  userEvent.click(
    within(screen.getByRole('radiogroup', { name: question })).getByRole('radio', { name: answer }),
  );

describe('EditForm 핀 옮기기', () => {
  it('지도를 넘기지 않으면 핀 옮기는 자리가 없다', () => {
    // 열어봐야 지도가 없는 버튼은 없느니만 못합니다.
    setup();

    expect(screen.queryByRole('button', { name: '핀이 엉뚱한 데 있어요' })).not.toBeInTheDocument();
  });

  it('눌러야 지도가 열린다', async () => {
    // 정정하러 오는 사람 대부분은 속성 한 칸을 고치러 왔습니다. 안 쓰는
    // 지도를 늘 띄우면 지도 로드가 매번 한 번씩 더 세어집니다.
    setup({}, mapStub({ lat: 51.52, lng: -0.08 }));

    expect(screen.queryByRole('button', { name: '지도에서 옮기기' })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: '핀이 엉뚱한 데 있어요' }));

    expect(screen.getByRole('button', { name: '지도에서 옮기기' })).toBeInTheDocument();
  });

  it('옮긴 자리를 함께 보낸다', async () => {
    const { onSubmit } = setup({}, mapStub({ lat: 51.52, lng: -0.08 }));

    await userEvent.click(screen.getByRole('button', { name: '핀이 엉뚱한 데 있어요' }));
    await userEvent.click(screen.getByRole('button', { name: '지도에서 옮기기' }));
    await userEvent.click(screen.getByRole('button', { name: '보내기' }));

    expect(onSubmit.mock.calls[0][0]).toMatchObject({ location: { lat: 51.52, lng: -0.08 } });
  });

  it('지도를 열었다가 안 움직이면 좌표를 보내지 않는다', async () => {
    /*
     * 열었다가 그냥 닫는 일이 흔합니다. "열었다"를 "옮겼다"로 세면 지금
     * 자리를 그대로 다시 보내게 되고, 관리자 줄에 아무것도 안 바뀌는
     * 카드가 섭니다.
     */
    const { onSubmit } = setup({}, mapStub({ lat: 51.52, lng: -0.08 }));

    await userEvent.click(screen.getByRole('button', { name: '핀이 엉뚱한 데 있어요' }));
    await userEvent.click(screen.getByRole('button', { name: '다 맞아요' }));

    expect(onSubmit.mock.calls[0][0]).not.toHaveProperty('location');
  });

  it('지금 자리와 같은 곳으로 옮기면 보내지 않는다', async () => {
    const { onSubmit } = setup({}, mapStub({ lat: 51.50366, lng: -0.0993 }));

    await userEvent.click(screen.getByRole('button', { name: '핀이 엉뚱한 데 있어요' }));
    await userEvent.click(screen.getByRole('button', { name: '지도에서 옮기기' }));
    await userEvent.click(screen.getByRole('button', { name: '다 맞아요' }));

    expect(onSubmit.mock.calls[0][0]).not.toHaveProperty('location');
  });

  it('핀은 그대로 두겠다고 하면 옮긴 것이 취소된다', async () => {
    const { onSubmit } = setup({}, mapStub({ lat: 51.52, lng: -0.08 }));

    await userEvent.click(screen.getByRole('button', { name: '핀이 엉뚱한 데 있어요' }));
    await userEvent.click(screen.getByRole('button', { name: '지도에서 옮기기' }));
    await userEvent.click(screen.getByRole('button', { name: '핀은 그대로 둘게요' }));
    await userEvent.click(screen.getByRole('button', { name: '다 맞아요' }));

    expect(onSubmit.mock.calls[0][0]).not.toHaveProperty('location');
  });
});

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

  it('아무것도 안 고쳤으면 다 맞다고 말할 수 있다', async () => {
    const { onSubmit } = setup();

    /*
     * 꺼진 버튼은 "여기서 할 일이 없다"고 말합니다. 그런데 가서 보고 온
     * 사람에게는 할 일이 있습니다 -- 다 맞다고 말해주는 것. 그게 마지막
     * 확인 시각을 새로 고칠 수 있는 유일한 근거입니다.
     */
    const button = screen.getByRole('button', { name: '다 맞아요' });
    expect(button).toBeEnabled();

    await userEvent.click(button);

    expect(onSubmit).toHaveBeenCalledWith({
      placeId: 'scenery',
      categorySlug: 'cafe',
      changes: {},
      confirmed: true,
    });
  });

  it('뭔가 고치면 버튼이 보내기로 바뀐다', async () => {
    const { onSubmit } = setup();

    await choose('하이체어', '있음');

    expect(screen.queryByRole('button', { name: '다 맞아요' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: '보내기' }));

    // 고친 제출에는 확인을 붙이지 않습니다. 고치면서 나머지를 그대로 뒀다는
    // 것 자체가 이미 확인이고, 승인하면 어차피 시각이 새로 고쳐집니다.
    expect(onSubmit.mock.calls[0][0]).not.toHaveProperty('confirmed');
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

  it('되돌리면 다시 확인 쪽으로 돌아간다', async () => {
    setup();

    await choose('하이체어', '있음');
    expect(screen.getByRole('button', { name: '보내기' })).toBeInTheDocument();

    await choose('하이체어', '없음');

    // 골랐다가 되돌린 흔적을 제안으로 보내면 관리자가 빈 카드를 넘깁니다.
    expect(screen.queryByRole('button', { name: '보내기' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: '다 맞아요' })).toBeInTheDocument();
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

  it('고치는 중에는 지도가 안 바뀐다고 미리 말한다', async () => {
    setup();

    await choose('하이체어', '있음');

    /*
     * 이 말이 없으면 보낸 뒤 지도를 열어보고 그대로인 걸 보고 실패한 줄
     * 압니다. 그러면 같은 제안을 몇 번씩 보냅니다.
     */
    expect(screen.getByText(/관리자가 확인한 뒤 반영돼요/)).toBeInTheDocument();
  });

  it('안 고쳤을 때는 확인이 무슨 뜻인지 말한다', () => {
    setup();

    // 「다 맞아요」만 덩그러니 있으면 눌러도 되는 건지 알 수 없습니다.
    expect(screen.getByText(/언제 확인했는지가 남아요/)).toBeInTheDocument();
  });

  it('그만두면 부르는 쪽에 알린다', async () => {
    const { onCancel } = setup();

    await userEvent.click(screen.getByRole('button', { name: '그만두기' }));

    expect(onCancel).toHaveBeenCalled();
  });

  it('링크만 더해도 보낼 수 있다', async () => {
    const { onSubmit } = setup();

    await userEvent.type(
      screen.getByLabelText(/링크 더하기/),
      'https://www.instagram.com/reel/Abc/',
    );
    // 링크만 적어도 보낼 거리가 생깁니다. 속성을 하나도 안 고쳐도요.
    await userEvent.click(screen.getByRole('button', { name: '보내기' }));

    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({ link: 'https://www.instagram.com/reel/Abc/' }),
    );
  });

  it('링크를 안 적었으면 그 칸을 보내지 않는다', async () => {
    const { onSubmit } = setup();

    await userEvent.click(screen.getByRole('button', { name: '다 맞아요' }));

    // 빈 값을 보내면 서버가 "https://로 시작하는 주소를 넣어주세요"로
    // 거절합니다. 안 적은 것은 잘못이 아닙니다.
    expect(onSubmit).toHaveBeenCalledWith(expect.not.objectContaining({ link: expect.anything() }));
  });

  it('지금 달린 링크를 칸에 채워두지 않는다', () => {
    setup();

    // 이 칸은 고치기가 아니라 더하기입니다. 채워두면 지우고 다른 것을
    // 넣는 순간 앞의 것이 사라지는 것처럼 보이는데, 승인은 더하기만 합니다.
    expect(screen.getByLabelText(/링크 더하기/)).toHaveValue('');
  });
});
