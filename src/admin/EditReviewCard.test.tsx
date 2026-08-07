import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { QueuedEdit } from '../shared/placeEditRow';
import { INITIAL_ATTRIBUTES, INITIAL_CATEGORIES } from '../shared/taxonomy';
import { EditReviewCard } from './EditReviewCard';

const queued = (overrides: Partial<QueuedEdit> = {}): QueuedEdit => ({
  id: 'e1',
  placeId: 'scenery',
  place: {
    name: 'Scenery',
    categorySlug: 'cafe',
    attributes: { highChair: false, strollerIndoor: 'folded' },
  },
  changes: { highChair: { from: false, to: true } },
  closed: false,
  confirmed: false,
  status: 'pending',
  createdAt: '2026-08-06T09:00:00.000Z',
  ...overrides,
});

const setup = (props: Partial<Parameters<typeof EditReviewCard>[0]> = {}) => {
  const onApprove = vi.fn();
  const onReject = vi.fn();
  const onSkip = vi.fn();
  render(
    <EditReviewCard
      edit={queued()}
      categories={INITIAL_CATEGORIES}
      attributes={INITIAL_ATTRIBUTES}
      onApprove={onApprove}
      onReject={onReject}
      onSkip={onSkip}
      {...props}
    />,
  );
  return { onApprove, onReject, onSkip };
};

const approve = () => userEvent.click(screen.getByRole('button', { name: '승인' }));

describe('EditReviewCard 핀 이동', () => {
  it('얼마나 옮기는지 미터로 말한다', () => {
    /*
     * 좌표 두 쌍을 나란히 적어봐야 관리자는 그 차이를 못 읽습니다.
     * 50m는 입구를 맞추는 정정이고 3km는 다른 장소이거나 장난입니다.
     */
    setup({
      edit: queued({
        changes: {},
        location: { lat: 51.5052, lng: -0.0993 },
        place: {
          name: 'Scenery',
          categorySlug: 'cafe',
          attributes: {},
          location: { lat: 51.50366, lng: -0.0993 },
        },
      }),
    });

    expect(screen.getByText(/m 옮겨요/)).toBeInTheDocument();
  });

  it('지금 자리를 모르면 거리 없이 말한다', () => {
    // 오래된 조회에는 좌표 컬럼이 없을 수 있습니다. 그때 0m라고 하면
    // 안 옮기는 제안처럼 보입니다.
    setup({
      edit: queued({
        changes: {},
        location: { lat: 51.5052, lng: -0.0993 },
        place: { name: 'Scenery', categorySlug: 'cafe', attributes: {} },
      }),
    });

    expect(screen.getByText('옮기자는 제안이에요')).toBeInTheDocument();
  });

  it('핀 이동을 빼면 반영하지 않는다', async () => {
    const { onApprove } = setup({
      edit: queued({
        changes: {},
        location: { lat: 51.5052, lng: -0.0993 },
        place: {
          name: 'Scenery',
          categorySlug: 'cafe',
          attributes: {},
          location: { lat: 51.50366, lng: -0.0993 },
        },
      }),
    });

    await userEvent.click(screen.getByRole('button', { name: '이 줄 빼기' }));
    await userEvent.click(screen.getByRole('button', { name: '승인' }));

    expect(onApprove).toHaveBeenCalledWith([], false, false);
  });

  it('핀만 옮기는 제안도 승인하면 한 줄이 반영된다고 말한다', () => {
    setup({
      edit: queued({
        changes: {},
        location: { lat: 51.5052, lng: -0.0993 },
        place: {
          name: 'Scenery',
          categorySlug: 'cafe',
          attributes: {},
          location: { lat: 51.50366, lng: -0.0993 },
        },
      }),
    });

    expect(screen.getByText(/1줄이 반영되고/)).toBeInTheDocument();
  });
});

describe('EditReviewCard', () => {
  it('어느 장소의 제안인지 먼저 보여준다', () => {
    setup();

    expect(screen.getByRole('heading', { name: 'Scenery' })).toBeInTheDocument();
  });

  it('무엇이 무엇으로 바뀌는지 사람 말로 보여준다', () => {
    setup();

    // 코드값(highChair, true)을 그대로 보여주면 판정할 수 없습니다.
    expect(screen.getByText('하이체어')).toBeInTheDocument();
    expect(screen.getByText('없음')).toBeInTheDocument();
    expect(screen.getByText('있음')).toBeInTheDocument();
  });

  it('기본은 모든 줄을 반영한다', async () => {
    const { onApprove } = setup();

    await approve();

    expect(onApprove).toHaveBeenCalledWith(['highChair'], false, false);
  });

  it('뺀 줄만 빼고 승인한다', async () => {
    const { onApprove } = setup({
      edit: queued({
        changes: {
          highChair: { from: false, to: true },
          kidsMenu: { from: null, to: true },
        },
      }),
    });

    await userEvent.click(screen.getAllByRole('button', { name: '이 줄 빼기' })[0]);
    await approve();

    // 한 줄은 맞고 한 줄은 틀린 제안이 가장 흔합니다. 전체 거절이면 맞는
    // 줄이 버려지고 전체 승인이면 틀린 값이 지도에 올라갑니다.
    expect(onApprove).toHaveBeenCalledWith(['kidsMenu'], false, false);
  });

  it('뺀 줄을 다시 넣을 수 있다', async () => {
    const { onApprove } = setup();

    await userEvent.click(screen.getByRole('button', { name: '이 줄 빼기' }));
    await userEvent.click(screen.getByRole('button', { name: '다시 넣기' }));
    await approve();

    expect(onApprove).toHaveBeenCalledWith(['highChair'], false, false);
  });

  it('그새 바뀐 줄은 그렇게 말하고 반영하지 않는다', async () => {
    const { onApprove } = setup({
      edit: queued({
        // 제안자는 '없음'을 봤는데 지금은 '있음'입니다. 그 사이 누가 고쳤습니다.
        place: { name: 'Scenery', categorySlug: 'cafe', attributes: { highChair: true } },
      }),
    });

    expect(screen.getByText(/그새/)).toBeInTheDocument();
    expect(screen.getByText(/반영되지 않아요/)).toBeInTheDocument();

    await approve();

    /*
     * applyAttributeChanges가 어차피 건너뜁니다. 여기서 보내면 화면이
     * "반영됨"이라고 한 줄이 실제로는 안 되어서, 관리자가 반영된 줄 알고
     * 넘어갑니다.
     */
    expect(onApprove).toHaveBeenCalledWith([], false, false);
  });

  it('그새 바뀐 줄에는 빼기 버튼을 두지 않는다', () => {
    setup({
      edit: queued({
        place: { name: 'Scenery', categorySlug: 'cafe', attributes: { highChair: true } },
      }),
    });

    // 고를 수 있는 것처럼 그리면 관리자가 이 줄이 반영된 줄 압니다.
    expect(screen.queryByRole('button', { name: '이 줄 빼기' })).not.toBeInTheDocument();
  });

  it('분류 변경을 따로 고를 수 있다', async () => {
    const { onApprove } = setup({ edit: queued({ newCategorySlug: 'restaurant' }) });

    expect(screen.getByText('카페')).toBeInTheDocument();
    expect(screen.getByText('레스토랑')).toBeInTheDocument();

    await approve();
    expect(onApprove).toHaveBeenCalledWith(['highChair'], true, false);
  });

  it('분류 변경만 빼고 속성은 반영할 수 있다', async () => {
    const { onApprove } = setup({ edit: queued({ newCategorySlug: 'restaurant' }) });

    // 분류 줄의 빼기 버튼이 먼저 그려집니다.
    await userEvent.click(screen.getAllByRole('button', { name: '이 줄 빼기' })[0]);
    await approve();

    expect(onApprove).toHaveBeenCalledWith(['highChair'], false, false);
  });

  it('이미 그 분류면 반영할 게 없다고 말한다', () => {
    setup({ edit: queued({ newCategorySlug: 'cafe' }) });

    expect(screen.getByText(/이미 이 분류예요/)).toBeInTheDocument();
  });

  it('확인만 한 제출은 무엇을 판정하는지 말해준다', () => {
    setup({ edit: queued({ changes: {}, confirmed: true }) });

    /*
     * 표가 비어 있는 카드라, 이 줄이 없으면 관리자는 왜 이게 줄에 섰는지
     * 알 수 없습니다. 판정할 것은 하나입니다 -- 이 사람 말을 믿고 확인한
     * 날짜를 오늘로 옮길 것인가.
     */
    expect(screen.getByText(/다 맞다고 해요/)).toBeInTheDocument();
    expect(screen.getByText(/확인한 날짜가 오늘로/)).toBeInTheDocument();
  });

  it('폐업 신고는 맨 위에서 말한다', () => {
    setup({
      edit: queued({
        closed: true,
        note: '지난주에 갔더니 임대 안내문이 붙어 있었어요.',
        changes: {},
      }),
    });

    // 속성 몇 칸 고치는 것과 무게가 다릅니다. 표 아래에 묻어두면 놓칩니다.
    expect(screen.getByText('문을 닫았다는 신고예요.')).toBeInTheDocument();
    expect(screen.getByText('지난주에 갔더니 임대 안내문이 붙어 있었어요.')).toBeInTheDocument();
  });

  it('몇 줄이 반영되는지 숫자로 말한다', () => {
    setup({ edit: queued({ newCategorySlug: 'restaurant' }) });

    expect(screen.getByText(/2줄이 반영되고/)).toBeInTheDocument();
  });

  it('반영될 게 없으면 그렇게 말한다', async () => {
    setup();

    await userEvent.click(screen.getByRole('button', { name: '이 줄 빼기' }));

    /*
     * "아무것도 안 바뀐다"고 하면 눌러도 소용없는 줄 압니다. 바꾸는 것이
     * 없어도 승인은 확인한 날짜를 새로 고칩니다.
     */
    expect(screen.getByText(/확인한 날짜가 오늘로/)).toBeInTheDocument();
  });

  it('정의가 없는 속성은 줄을 만들지 않는다', async () => {
    const { onApprove } = setup({
      edit: queued({ changes: { 사라진속성: { from: null, to: 'x' } } }),
    });

    // 키만 그려봐야 판정할 수 없고, 반영도 안 됩니다.
    expect(screen.getByText(/확인한 날짜가 오늘로/)).toBeInTheDocument();

    await approve();
    expect(onApprove).toHaveBeenCalledWith([], false, false);
  });

  it('거절은 사유를 고르는 두 걸음이다', async () => {
    const { onReject } = setup();

    await userEvent.click(screen.getByRole('button', { name: '거절' }));
    expect(onReject).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole('button', { name: '사실과 달라요' }));
    expect(onReject).toHaveBeenCalledWith('wrong');
  });

  it('후기용 사유는 여기 나타나지 않는다', async () => {
    setup();

    await userEvent.click(screen.getByRole('button', { name: '거절' }));

    // 정정에는 사진이 없습니다.
    expect(screen.queryByRole('button', { name: '사람이 찍혔어요' })).not.toBeInTheDocument();
  });

  it('사유 화면에서 취소하면 거절 버튼으로 돌아온다', async () => {
    const { onReject } = setup();

    await userEvent.click(screen.getByRole('button', { name: '거절' }));
    await userEvent.click(screen.getByRole('button', { name: '취소' }));

    expect(onReject).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: '거절' })).toHaveFocus();
  });

  it('다음 건으로 넘어가면 사유 화면과 뺀 줄을 잊는다', async () => {
    const onApprove = vi.fn();
    const view = render(
      <EditReviewCard
        edit={queued()}
        categories={INITIAL_CATEGORIES}
        attributes={INITIAL_ATTRIBUTES}
        onApprove={onApprove}
        onReject={vi.fn()}
        onSkip={vi.fn()}
      />,
    );

    await userEvent.click(screen.getByRole('button', { name: '이 줄 빼기' }));
    view.rerender(
      <EditReviewCard
        edit={queued({ id: 'e2' })}
        categories={INITIAL_CATEGORIES}
        attributes={INITIAL_ATTRIBUTES}
        onApprove={onApprove}
        onReject={vi.fn()}
        onSkip={vi.fn()}
      />,
    );

    /*
     * 앞 카드에서 뺀 속성 키가 남으면, 다음 제안이 같은 속성을 고치려 할 때
     * 조용히 함께 빠집니다. 정정은 같은 속성이 반복해서 올라오는 것이
     * 자연스러워서 실제로 자주 겹칩니다.
     */
    await approve();
    expect(onApprove).toHaveBeenCalledWith(['highChair'], false, false);
  });

  it('보내는 중에는 아무것도 누를 수 없다', () => {
    setup({ sending: true });

    for (const name of ['거절', '나중에', '승인', '이 줄 빼기']) {
      expect(screen.getByRole('button', { name })).toBeDisabled();
    }
  });

  it('나중에는 한 번에 넘어간다', async () => {
    const { onSkip } = setup();

    await userEvent.click(screen.getByRole('button', { name: '나중에' }));

    expect(onSkip).toHaveBeenCalled();
  });
});
