import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { QueuedReview } from '../shared/review';
import { VisitReviewQueue } from './VisitReviewQueue';

const review = (overrides: Partial<QueuedReview> = {}): QueuedReview => ({
  id: 'r1',
  placeId: 'london-fields',
  placeName: 'London Fields Playground',
  body: '물놀이터는 6월 첫 주부터 열었어요. 수건 꼭 챙기세요.',
  photos: [{ path: '2026-08/a.jpg' }],
  photoUrls: ['https://x/a?token=t'],
  status: 'pending',
  createdAt: '2026-08-01T09:00:00.000Z',
  ...overrides,
});

const setup = (
  reviews: QueuedReview[] = [review()],
  result: { ok: boolean; message?: string } = { ok: true },
) => {
  const onDecide = vi.fn(async () => result);
  const onRefresh = vi.fn();
  render(<VisitReviewQueue reviews={reviews} onDecide={onDecide} onRefresh={onRefresh} />);
  return { onDecide, onRefresh };
};

describe('VisitReviewQueue', () => {
  it('한 번에 한 건만 보여준다', () => {
    setup([review(), review({ id: 'r2', placeName: 'Hackney Museum' })]);

    // 두 장이 한 화면에 있으면 어느 것을 판정하는지 흐려집니다.
    expect(screen.getByRole('heading', { name: 'London Fields Playground' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Hackney Museum' })).not.toBeInTheDocument();
    expect(screen.getByText('2건 남음')).toBeInTheDocument();
  });

  it('그 장소의 추천 이유를 카드에 넘긴다', () => {
    setup([review({ placeSummary: '모래놀이터가 넓고 그늘이 있어요.' })]);

    // 판정에 쓰는 맥락입니다. 서버가 실어 보낸 것이 화면까지 와야 뜻이 있습니다.
    expect(screen.getByText('모래놀이터가 넓고 그늘이 있어요.')).toBeInTheDocument();
  });

  it('승인하면 남길 사진 목록까지 함께 보낸다', async () => {
    const { onDecide, onRefresh } = setup();

    await userEvent.click(screen.getByRole('button', { name: '승인' }));

    // keepPhotos가 빠지면 서버는 "고르지 않았다"로 읽고 전부 올립니다.
    expect(onDecide).toHaveBeenCalledWith({
      id: 'r1',
      from: 'pending',
      decision: 'approve',
      keepPhotos: ['2026-08/a.jpg'],
    });
    expect(onRefresh).toHaveBeenCalled();
  });

  it('사진을 빼고 승인하면 뺀 것은 빠진 채로 간다', async () => {
    const { onDecide } = setup();

    await userEvent.click(screen.getByRole('button', { name: '이 사진 빼기' }));
    await userEvent.click(screen.getByRole('button', { name: '승인' }));

    expect(onDecide).toHaveBeenCalledWith(
      expect.objectContaining({ decision: 'approve', keepPhotos: [] }),
    );
  });

  it('거절은 사유를 함께 보낸다', async () => {
    const { onDecide } = setup();

    await userEvent.click(screen.getByRole('button', { name: '거절' }));
    await userEvent.click(screen.getByRole('button', { name: '사람이 찍혔어요' }));

    expect(onDecide).toHaveBeenCalledWith({
      id: 'r1',
      from: 'pending',
      decision: 'reject',
      reason: 'person',
    });
  });

  it('나중에는 서버를 부르지 않고 줄 뒤로 보낸다', async () => {
    const { onDecide } = setup([review(), review({ id: 'r2', placeName: 'Hackney Museum' })]);

    await userEvent.click(screen.getByRole('button', { name: '나중에' }));

    /*
     * 판단이 안 서는 건에 아무것도 기록하지 않는 것이 요점입니다. 여기서
     * 서버를 부르면 "나중에"가 판정이 되고, 새로고침해도 안 돌아옵니다.
     */
    expect(onDecide).not.toHaveBeenCalled();
    expect(screen.getByRole('heading', { name: 'Hackney Museum' })).toBeInTheDocument();
  });

  it('보내지 못하면 카드를 넘기지 않는다', async () => {
    setup([review()], { ok: false, message: '이미 처리한 후기예요.' });

    await userEvent.click(screen.getByRole('button', { name: '승인' }));

    // 실패했는데 다음으로 넘어가면 그 건이 처리된 것처럼 보입니다.
    expect(await screen.findByRole('alert')).toHaveTextContent('이미 처리한 후기예요.');
    expect(screen.getByRole('heading', { name: 'London Fields Playground' })).toBeInTheDocument();
  });

  it('직전 한 건은 되돌린다', async () => {
    const { onDecide } = setup();

    await userEvent.click(screen.getByRole('button', { name: '승인' }));
    await userEvent.click(await screen.findByRole('button', { name: '되돌리기' }));

    // 되돌리기도 판정입니다. 방금 만든 상태를 from으로 보내야 서버가 그
    // 사이 바뀐 것을 덮어쓰지 않습니다.
    expect(onDecide).toHaveBeenLastCalledWith({ id: 'r1', from: 'approved', decision: 'undo' });
  });

  it('거절을 되돌릴 때는 거절 상태를 보낸다', async () => {
    const { onDecide } = setup();

    await userEvent.click(screen.getByRole('button', { name: '거절' }));
    await userEvent.click(screen.getByRole('button', { name: '광고·스팸' }));
    await userEvent.click(await screen.findByRole('button', { name: '되돌리기' }));

    // approved로 보내면 서버가 "지금 상태가 다르다"며 거절해, 되돌리기가
    // 조용히 안 먹습니다.
    expect(onDecide).toHaveBeenLastCalledWith({ id: 'r1', from: 'rejected', decision: 'undo' });
  });

  it('볼 게 없으면 그렇게 말한다', () => {
    setup([]);

    // 오류처럼 보이면 안 됩니다. 대부분의 날은 이게 정상입니다.
    expect(screen.getByText('지금 볼 후기가 없어요.')).toBeInTheDocument();
  });
});
