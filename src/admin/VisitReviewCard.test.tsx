import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { QueuedReview } from '../shared/review';
import { VisitReviewCard } from './VisitReviewCard';

const queued = (overrides: Partial<QueuedReview> = {}): QueuedReview => ({
  id: 'r1',
  placeId: 'london-fields',
  placeName: 'London Fields Playground',
  body: '물놀이터는 6월 첫 주부터 열었어요. 수건 꼭 챙기세요.',
  photos: [{ path: '2026-08/a.jpg' }, { path: '2026-08/b.jpg' }],
  photoUrls: ['https://x/a?token=t', 'https://x/b?token=t'],
  status: 'pending',
  createdAt: '2026-08-01T09:00:00.000Z',
  ...overrides,
});

const setup = (props: Partial<Parameters<typeof VisitReviewCard>[0]> = {}) => {
  const onApprove = vi.fn();
  const onReject = vi.fn();
  const onSkip = vi.fn();
  const view = render(
    <VisitReviewCard
      review={queued()}
      onApprove={onApprove}
      onReject={onReject}
      onSkip={onSkip}
      {...props}
    />,
  );
  return { onApprove, onReject, onSkip, view };
};

describe('VisitReviewCard', () => {
  it('어느 장소의 후기인지 먼저 보여준다', () => {
    setup();

    // 글만 떼어놓고는 광고인지 사실인지 판정할 수 없습니다.
    expect(
      screen.getByRole('heading', { name: 'London Fields Playground' }),
    ).toBeInTheDocument();
  });

  it('장소 이름을 못 받았으면 id라도 보여준다', () => {
    setup({ review: queued({ placeName: undefined }) });

    // 어느 장소인지 아예 모르는 채로 판정하게 두지 않습니다.
    expect(screen.getByRole('heading', { name: 'london-fields' })).toBeInTheDocument();
  });

  it('판정에 쓸 맥락으로 등록자 글을 함께 보여준다', () => {
    setup({ placeSummary: '모래놀이터가 넓고 그늘이 있어요.' });

    expect(screen.getByText('모래놀이터가 넓고 그늘이 있어요.')).toBeInTheDocument();
    expect(screen.getByText('등록자 글')).toBeInTheDocument();
  });

  it('사진을 서명 주소로 그린다', () => {
    setup();

    // 대기 버킷은 비공개라 공개 주소가 없습니다.
    const images = screen.getAllByRole('img');
    expect(images).toHaveLength(2);
    expect(images[0]).toHaveAttribute('src', 'https://x/a?token=t');
  });

  it('주소를 못 만든 사진은 그렇게 말한다', () => {
    setup({ review: queued({ photos: [{ path: 'a.jpg' }], photoUrls: [''] }) });

    // 안 보이는 사진을 승인하면 그림 없는 후기가 지도에 올라갑니다.
    expect(screen.getByText(/사진을 불러오지 못했어요/)).toBeInTheDocument();
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
  });

  it('기본은 사진을 전부 남긴다', async () => {
    const { onApprove } = setup();

    await userEvent.click(screen.getByRole('button', { name: '승인' }));

    expect(onApprove).toHaveBeenCalledWith(['2026-08/a.jpg', '2026-08/b.jpg']);
  });

  it('뺀 사진만 빼고 승인한다', async () => {
    const { onApprove } = setup();

    await userEvent.click(screen.getAllByRole('button', { name: '이 사진 빼기' })[0]);
    await userEvent.click(screen.getByRole('button', { name: '승인' }));

    /*
     * 글은 멀쩡한데 사진에 남의 아이 얼굴만 있는 경우가 가장 흔할 텐데,
     * 전체 거절이면 좋은 글이 버려지고 전체 승인이면 얼굴이 공개로 갑니다.
     */
    expect(onApprove).toHaveBeenCalledWith(['2026-08/b.jpg']);
  });

  it('뺀 사진을 다시 넣을 수 있다', async () => {
    const { onApprove } = setup();

    await userEvent.click(screen.getAllByRole('button', { name: '이 사진 빼기' })[0]);
    await userEvent.click(screen.getByRole('button', { name: '다시 넣기' }));
    await userEvent.click(screen.getByRole('button', { name: '승인' }));

    // 되돌리려고 카드를 다시 불러와야 하면 판정이 멈춥니다.
    expect(onApprove).toHaveBeenCalledWith(['2026-08/a.jpg', '2026-08/b.jpg']);
  });

  it('몇 장이 빠지는지 숫자로 말한다', async () => {
    setup();

    await userEvent.click(screen.getAllByRole('button', { name: '이 사진 빼기' })[0]);

    // 흐릿해진 그림만으로는 승인을 누르는 순간 무엇이 올라가는지 확신할 수
    // 없습니다.
    expect(screen.getByText(/사진 1장을 빼고 올립니다/)).toBeInTheDocument();
  });

  it('사진을 다 빼면 글만 올라간다고 알려준다', async () => {
    setup();

    for (const button of screen.getAllByRole('button', { name: '이 사진 빼기' })) {
      await userEvent.click(button);
    }

    expect(screen.getByText(/글만 올라가요/)).toBeInTheDocument();
  });

  it('거절은 사유를 고르는 두 걸음이다', async () => {
    const { onReject } = setup();

    await userEvent.click(screen.getByRole('button', { name: '거절' }));
    expect(onReject).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole('button', { name: '사람이 찍혔어요' }));
    expect(onReject).toHaveBeenCalledWith('person');
  });

  it('장소용 사유는 여기 나타나지 않는다', async () => {
    setup();

    await userEvent.click(screen.getByRole('button', { name: '거절' }));

    // 같은 사실을 두 사람이 쓴 것은 중복이 아니라 확증입니다.
    expect(screen.queryByRole('button', { name: '이미 있는 곳' })).not.toBeInTheDocument();
  });

  it('사유 화면에서 취소하면 거절 버튼으로 돌아온다', async () => {
    const { onReject } = setup();

    await userEvent.click(screen.getByRole('button', { name: '거절' }));
    await userEvent.click(screen.getByRole('button', { name: '취소' }));

    /*
     * 취소가 맨 아래 전폭인 이유입니다. 바로 앞 화면에서 그 자리는 "승인"이라,
     * 잘못 누른 걸 못 본 채 습관대로 누르면 거절이 확정됩니다.
     */
    expect(onReject).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: '거절' })).toHaveFocus();
  });

  it('다음 건으로 넘어가면 사유 화면과 뺀 사진을 잊는다', async () => {
    const { view, onApprove } = setup();

    await userEvent.click(screen.getAllByRole('button', { name: '이 사진 빼기' })[0]);
    view.rerender(
      <VisitReviewCard
        review={queued({ id: 'r2' })}
        onApprove={onApprove}
        onReject={vi.fn()}
        onSkip={vi.fn()}
      />,
    );

    // 앞 카드에서 뺀 경로가 남으면, 다음 후기의 사진이 우연히 같은 자리에
    // 있을 때 조용히 함께 빠집니다.
    await userEvent.click(screen.getByRole('button', { name: '승인' }));
    expect(onApprove).toHaveBeenCalledWith(['2026-08/a.jpg', '2026-08/b.jpg']);
  });

  it('보내는 중에는 아무것도 누를 수 없다', () => {
    setup({ sending: true });

    // 같은 건을 두 번 보내면 두 번째는 "이미 처리했어요"로 되돌아옵니다.
    for (const name of ['거절', '나중에', '승인']) {
      expect(screen.getByRole('button', { name })).toBeDisabled();
    }
  });

  it('나중에는 한 번에 넘어간다', async () => {
    const { onSkip } = setup();

    await userEvent.click(screen.getByRole('button', { name: '나중에' }));

    expect(onSkip).toHaveBeenCalled();
  });
});
