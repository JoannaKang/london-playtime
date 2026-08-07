import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { QueuedEdit } from '../shared/placeEditRow';
import { INITIAL_ATTRIBUTES, INITIAL_CATEGORIES } from '../shared/taxonomy';
import { EditReviewQueue, type EditDecision } from './EditReviewQueue';

const edit = (overrides: Partial<QueuedEdit> = {}): QueuedEdit => ({
  id: 'e1',
  placeId: 'scenery',
  place: { name: 'Scenery', categorySlug: 'cafe', attributes: { highChair: false } },
  changes: { highChair: { from: false, to: true } },
  closed: false,
  confirmed: false,
  status: 'pending',
  createdAt: '2026-08-06T09:00:00.000Z',
  ...overrides,
});

const setup = (
  edits: QueuedEdit[] = [edit()],
  result: { ok: boolean; message?: string } = { ok: true },
) => {
  const onDecide = vi.fn(async (_input: EditDecision) => result);
  render(
    <EditReviewQueue
      edits={edits}
      categories={INITIAL_CATEGORIES}
      attributes={INITIAL_ATTRIBUTES}
      onDecide={onDecide}
    />,
  );
  return { onDecide };
};

describe('EditReviewQueue', () => {
  it('한 번에 한 건만 보여준다', () => {
    setup([edit(), edit({ id: 'e2', place: { ...edit().place, name: 'Hackney Museum' } })]);

    expect(screen.getByRole('heading', { name: 'Scenery' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Hackney Museum' })).not.toBeInTheDocument();
    expect(screen.getByText('2건 남음')).toBeInTheDocument();
  });

  it('승인하면 카드가 고른 것을 그대로 보낸다', async () => {
    const { onDecide } = setup([edit({ newCategorySlug: 'restaurant' })]);

    await userEvent.click(screen.getByRole('button', { name: '승인' }));

    // 어느 줄을 뺐는지, 어느 줄이 낡았는지 아는 것은 카드뿐입니다.
    // placeId가 함께 가야 서버가 반영 직전에 그 장소를 다시 읽습니다.
    expect(onDecide).toHaveBeenCalledWith({
      id: 'e1',
      placeId: 'scenery',
      decision: 'approve',
      applyKeys: ['highChair'],
      applyCategory: true,
      applyLocation: false,
    });
  });

  it('뺀 줄은 빠진 채로 간다', async () => {
    const { onDecide } = setup();

    await userEvent.click(screen.getByRole('button', { name: '이 줄 빼기' }));
    await userEvent.click(screen.getByRole('button', { name: '승인' }));

    expect(onDecide).toHaveBeenCalledWith(
      expect.objectContaining({ applyKeys: [], applyCategory: false }),
    );
  });

  it('거절은 사유를 함께 보낸다', async () => {
    const { onDecide } = setup();

    await userEvent.click(screen.getByRole('button', { name: '거절' }));
    await userEvent.click(screen.getByRole('button', { name: '사실과 달라요' }));

    expect(onDecide).toHaveBeenCalledWith({
      id: 'e1',
      placeId: 'scenery',
      decision: 'reject',
      reason: 'wrong',
    });
  });

  it('나중에는 서버를 부르지 않고 줄 뒤로 보낸다', async () => {
    const { onDecide } = setup([
      edit(),
      edit({ id: 'e2', place: { ...edit().place, name: 'Hackney Museum' } }),
    ]);

    await userEvent.click(screen.getByRole('button', { name: '나중에' }));

    // 판단이 안 서는 건에 아무것도 기록하지 않는 것이 요점입니다.
    expect(onDecide).not.toHaveBeenCalled();
    expect(screen.getByRole('heading', { name: 'Hackney Museum' })).toBeInTheDocument();
  });

  it('보내지 못하면 카드를 넘기지 않는다', async () => {
    setup([edit()], { ok: false, message: '이미 처리한 제안이에요.' });

    await userEvent.click(screen.getByRole('button', { name: '승인' }));

    // 넘어가면 그 건이 처리된 것처럼 보입니다.
    expect(await screen.findByRole('alert')).toHaveTextContent('이미 처리한 제안이에요.');
    expect(screen.getByRole('heading', { name: 'Scenery' })).toBeInTheDocument();
  });

  it('볼 게 없으면 그렇게 말한다', () => {
    setup([]);

    // 오류처럼 보이면 안 됩니다. 대부분의 날은 이게 정상입니다.
    expect(screen.getByText('지금 볼 정정 제안이 없어요.')).toBeInTheDocument();
  });
});
