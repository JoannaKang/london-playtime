import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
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
  render(
    <ReviewsPanel
      category={park}
      placeName="London Fields Playground"
      load={async () => [review()]}
      {...props}
    />,
  );

/*
 * 사진 주소는 환경변수에서 옵니다. 안 넣으면 publicPhotoUrl이 null을 줘서
 * 사진이 통째로 안 그려지고, 그러면 "사진을 안 그린다"와 "설정이 없다"를
 * 구분할 수 없습니다.
 */
beforeEach(() => {
  vi.stubEnv('VITE_SUPABASE_URL', 'https://project.supabase.co');
  vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', 'sb_publishable_값');
});

afterEach(() => vi.unstubAllEnvs());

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

  it('불러오는 동안에는 후기 모양을 미리 그려둔다', () => {
    const { container } = setup({ load: () => new Promise(() => {}) });

    /*
     * 날짜 자리, 글 두 줄 자리, 사진 자리. 흰 상자에서 후기가 나타나면
     * "없던 것이 생기는" 것으로 보이지만, 회색 자리가 채워지면 "비어
     * 있던 것이 채워지는" 것으로 보입니다.
     */
    expect(container.querySelector('.reviews__skeleton-date')).not.toBeNull();
    expect(container.querySelectorAll('.reviews__skeleton-line')).toHaveLength(2);
    expect(container.querySelector('.reviews__skeleton-photo')).not.toBeNull();
  });

  it('미리 그린 모양은 낭독에 아무 말도 하지 않는다', () => {
    const { container } = setup({ load: () => new Promise(() => {}) });

    // 뜻이 없는 상자들입니다. 읽으면 "그림 넷"이라고만 들립니다.
    expect(container.querySelector('.reviews--loading')).toHaveAttribute('aria-hidden', 'true');
  });

  it('불러오는 동안에도 자리는 지킨다', () => {
    const { container } = setup({ load: () => new Promise(() => {}) });

    /*
     * 아무것도 안 그리면 자리까지 없어집니다. 시트 높이는 내용이 정하므로
     * 시트가 머리만 남기고 접혔다가 후기가 도착하면 다시 펴지고, 그 사이
     * 지도까지 두 번 따라 움직입니다. 화면 녹화에서 250px이 사라졌다
     * 돌아오는 것을 확인했습니다 -- 그게 "탭이 깜빡인다"의 정체였습니다.
     *
     * 글자는 여전히 없습니다. 높이만 있습니다.
     */
    const placeholder = container.querySelector('.reviews--loading');
    expect(placeholder).not.toBeNull();
    expect(placeholder?.textContent).toBe('');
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

describe('ReviewsPanel 사진', () => {
  it('붙은 사진을 공개 버킷 주소로 그린다', async () => {
    setup({ load: async () => [review({ photos: [{ path: '2026-08/a.jpg', width: 240, height: 180 }] })] });

    const image = await screen.findByRole('img');
    expect(image).toHaveAttribute(
      'src',
      'https://project.supabase.co/storage/v1/object/public/place-photos/2026-08/a.jpg',
    );
  });

  it('크기를 아는 사진은 자리를 미리 잡는다', async () => {
    setup({ load: async () => [review({ photos: [{ path: '2026-08/a.jpg', width: 240, height: 180 }] })] });

    // 없으면 사진이 뜨는 순간 아래 글이 밀립니다.
    const image = await screen.findByRole('img');
    expect(image).toHaveAttribute('width', '240');
    expect(image).toHaveAttribute('height', '180');
  });

  it('사진이 있다는 사실이 낭독에 남는다', async () => {
    setup({ load: async () => [review({ photos: [{ path: '2026-08/a.jpg' }] })] });

    // alt를 비우면 장식으로 취급되어 통째로 사라집니다. 무엇이 찍혔는지는
    // 몰라도 있다는 것은 말해줘야 합니다.
    expect(await screen.findByRole('img', { name: /London Fields Playground 사진 1/ })).toBeInTheDocument();
  });

  it('첫 사진은 미루지 않고 바로 받는다', async () => {
    setup({
      load: async () => [
        review({ photos: [{ path: '2026-08/a.jpg' }, { path: '2026-08/b.jpg' }] }),
      ],
    });

    // 탭을 열면 곧바로 화면 안입니다. lazy면 레이아웃이 끝난 뒤에야 요청이
    // 나가 눈에 띄게 늦습니다.
    const images = await screen.findAllByRole('img');
    expect(images[0]).not.toHaveAttribute('loading');
    expect(images[1]).toHaveAttribute('loading', 'lazy');
  });

  it('사진은 다 받은 뒤에 표시된다', async () => {
    setup({ load: async () => [review({ photos: [{ path: '2026-08/a.jpg' }] })] });

    const image = (await screen.findAllByRole('img'))[0];

    /*
     * 표시가 붙기 전에는 CSS가 투명하게 둡니다. 자리는 감싼 버튼이 회색으로
     * 잡고 있어서 레이아웃은 안 움직입니다.
     *
     * 이게 없으면 회색에서 사진으로 한 프레임에 바뀝니다. 화면 녹화에서
     * 글이 먼저 오고 네 프레임 뒤에 사진이 툭 나타나는 것이 보였고,
     * 그게 "후기가 있을 때만 깜빡인다"의 정체였습니다.
     */
    expect(image).not.toHaveAttribute('data-loaded');

    fireEvent.load(image);
    expect(image).toHaveAttribute('data-loaded');
  });

  it('두 장이면 옆으로 밀 수 있게 한다', async () => {
    setup({
      load: async () => [
        review({ photos: [{ path: '2026-08/a.jpg' }, { path: '2026-08/b.jpg' }] }),
      ],
    });

    await screen.findAllByRole('img');
    // 가로로 흐르는 것은 이 요소 안에서만입니다. 시트까지 번지면 장소명이
    // 화면 밖으로 밀려납니다.
    expect(document.querySelector('.reviews__photos--many')).toBeInTheDocument();
  });

  it('한 장이면 밀 것이 없으니 그대로 둔다', async () => {
    setup({ load: async () => [review({ photos: [{ path: '2026-08/a.jpg' }] })] });

    await screen.findByRole('img');
    expect(document.querySelector('.reviews__photos--many')).toBeNull();
  });

  it('설정이 없으면 사진 자리를 남기지 않는다', async () => {
    vi.unstubAllEnvs();
    setup({ load: async () => [review({ photos: [{ path: '2026-08/a.jpg' }] })] });

    // 빈 회색 칸은 "사진이 있는데 안 뜬다"고 말하면서 사용자가 할 수 있는
    // 일은 없습니다.
    await screen.findByRole('list');
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    expect(document.querySelector('.reviews__photos')).toBeNull();
  });

  it('사진 없는 후기에는 사진 자리를 그리지 않는다', async () => {
    setup();

    await screen.findByRole('list');
    expect(document.querySelector('.reviews__photos')).toBeNull();
  });

  it('눌러서 크게 볼 수 있다', async () => {
    setup({ load: async () => [review({ photos: [{ path: '2026-08/a.jpg' }] })] });

    /*
     * 버튼입니다. img에 onClick만 달면 키보드로는 닿지 않고 낭독기도 누를
     * 수 있는 것으로 읽지 않습니다.
     */
    await userEvent.click(
      await screen.findByRole('button', { name: /London Fields Playground 사진 1 크게 보기/ }),
    );

    expect(screen.getByRole('dialog')).toBeInTheDocument();

    /*
     * 크게 본 사진도 목록과 같은 이름으로 읽힙니다. 여기서 이름이 달라지면
     * 낭독기 사용자는 방금 누른 것이 어느 사진이었는지 잃습니다.
     */
    expect(
      within(screen.getByRole('dialog')).getByRole('img', {
        name: 'London Fields Playground 사진 1',
      }),
    ).toBeInTheDocument();
  });

  it('누른 사진부터 크게 보여준다', async () => {
    setup({
      load: async () => [
        review({ photos: [{ path: '2026-08/a.jpg' }, { path: '2026-08/b.jpg' }] }),
      ],
    });

    const openers = await screen.findAllByRole('button', { name: /크게 보기/ });
    await userEvent.click(openers[1]);

    // 첫 장부터 보여주면 누른 사람은 자기가 잘못 눌렀다고 생각합니다.
    expect(screen.getByText('2 / 2')).toBeInTheDocument();
  });

  it('닫으면 목록으로 돌아온다', async () => {
    setup({ load: async () => [review({ photos: [{ path: '2026-08/a.jpg' }] })] });

    const opener = await screen.findByRole('button', { name: /크게 보기/ });
    await userEvent.click(opener);
    await userEvent.click(screen.getByRole('button', { name: '닫기' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    // 눌렀던 사진으로 포커스가 돌아와야 다음 사진으로 이어서 넘어갑니다.
    expect(opener).toHaveFocus();
  });
});
