import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { PlaceReview } from '../shared/review';
import { INITIAL_CATEGORIES } from '../shared/taxonomy';
import { ReviewsPanel } from './ReviewsPanel';

const park = INITIAL_CATEGORIES.find((category) => category.slug === 'park');

const review = (overrides: Partial<PlaceReview> = {}): PlaceReview => ({
  id: 'r1',
  placeId: 'london-fields',
  body: '물놀이터는 6월 첫 주부터 열었어요.',
  photos: [],
  status: 'approved',
  createdAt: '2026-06-18T09:00:00.000Z',
  ...overrides,
});

const setup = (props: Partial<Parameters<typeof ReviewsPanel>[0]> = {}) =>
  render(<ReviewsPanel category={park} load={async () => [review()]} {...props} />);

describe('ReviewsPanel', () => {
  it('받은 후기를 순서대로 보여준다', async () => {
    setup({
      load: async () => [
        review({ id: 'r1', body: '첫째 글' }),
        review({ id: 'r2', body: '둘째 글' }),
      ],
    });

    // 순서가 뜻을 갖습니다. 최신이 위고 그 정렬이 곧 정보입니다.
    const items = await screen.findAllByRole('listitem');
    expect(items.map((item) => item.textContent)).toEqual([
      expect.stringContaining('첫째 글'),
      expect.stringContaining('둘째 글'),
    ]);
  });

  it('기계가 읽을 정확한 날짜를 함께 남긴다', async () => {
    setup();

    // 화면은 거칠게(연월), 기계는 정확하게.
    const when = await screen.findByText(/2026년 6월/);
    expect(when.tagName).toBe('TIME');
    expect(when).toHaveAttribute('dateTime', '2026-06-18T09:00:00.000Z');
  });

  it('목록이라는 사실이 낭독에 남는다', async () => {
    setup();

    // list-style: none을 주면 사파리가 목록 의미를 버립니다. 그러면
    // "목록, 항목 3개"가 안 들립니다.
    const list = await screen.findByRole('list');
    expect(list.tagName).toBe('OL');
    expect(list).toHaveAccessibleName('방문 후기');
  });

  it('아직 없으면 그 카테고리에서만 말이 되는 예를 든다', async () => {
    setup({ load: async () => [] });

    expect(await screen.findByText(/아직 방문 후기가 없어요/)).toBeInTheDocument();
    expect(screen.getByText(new RegExp(park!.reviewHint!))).toBeInTheDocument();
  });

  it('카테고리 정의가 없어도 빈 자리가 말이 된다', async () => {
    setup({ category: undefined, load: async () => [] });

    // 조각이 없으면 뒷문장만 씁니다. 문장이 짧아질 뿐 뜻은 그대로입니다.
    expect(await screen.findByText(/가보기 전에는 알 수가 없어요/)).toBeInTheDocument();
  });

  it('불러오는 동안에는 빈 자리를 먼저 보여주지 않는다', () => {
    setup({ load: () => new Promise(() => {}) });

    // 아직 모르는데 "없어요"라고 하면, 있는 후기를 없다고 말한 셈이 됩니다.
    expect(screen.queryByText(/아직 방문 후기가 없어요/)).not.toBeInTheDocument();
    expect(screen.queryByRole('list')).not.toBeInTheDocument();
  });

  it('못 불러오면 이유를 말하고 다시 시도할 길을 준다', async () => {
    let attempts = 0;
    const load = vi.fn(async () => {
      attempts += 1;
      if (attempts === 1) throw new Error('연결이 끊겼어요.');
      return [review()];
    });
    setup({ load });

    expect(await screen.findByText('연결이 끊겼어요.')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: '다시 시도' }));

    // 다시 눌렀을 때 아무 일도 안 나면 새로고침 말고는 길이 없습니다.
    expect(await screen.findByRole('list')).toBeInTheDocument();
  });

  it('실패를 빈 상태로 감추지 않는다', async () => {
    setup({ load: async () => Promise.reject(new Error('후기를 불러오지 못했어요. (500)')) });

    // "아직 없어요"로 보여주면 사람들이 같은 글을 또 씁니다.
    expect(await screen.findByText(/불러오지 못했어요/)).toBeInTheDocument();
    expect(screen.queryByText(/아직 방문 후기가 없어요/)).not.toBeInTheDocument();
  });

  it('쓸 길이 없으면 버튼을 그리지 않는다', async () => {
    setup();
    await screen.findByRole('list');

    expect(screen.queryByRole('button', { name: /후기 쓰기/ })).not.toBeInTheDocument();
  });

  it('쓸 길이 있으면 목록 아래에서 이어준다', async () => {
    const onWrite = vi.fn();
    setup({ onWrite });

    await userEvent.click(await screen.findByRole('button', { name: '방문 후기 쓰기' }));

    expect(onWrite).toHaveBeenCalled();
  });

  it('내용이 정해지면 높이가 달라졌다고 알린다', async () => {
    const onSettled = vi.fn();
    setup({ onSettled });

    // 후기가 도착하면서 시트가 길어집니다. 안 알리면 지도가 예전 높이로
    // 계산해서 방금 누른 핀이 시트 뒤에 숨습니다.
    await waitFor(() => expect(onSettled).toHaveBeenCalled());
  });
});
