import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { LinkProbe, type ProbeReport } from './LinkProbe';

const REEL = 'https://www.instagram.com/reel/Cabc123/';

const answering = (value: ProbeReport) => vi.fn(async () => ({ ok: true as const, value }));

/** 주소를 넣고 확인을 누릅니다. */
const ask = async (url = REEL) => {
  await userEvent.type(screen.getByLabelText('인스타 게시물 주소'), url);
  await userEvent.click(screen.getByRole('button', { name: '확인' }));
};

describe('LinkProbe', () => {
  it('받은 것을 사람이 읽을 모양으로 보여준다', async () => {
    render(
      <LinkProbe
        probe={answering({
          found: { authorName: 'cuddlecocoon', title: '릴스 제목', width: 640, height: 800 },
        })}
      />,
    );
    await ask();

    expect(await screen.findByText('cuddlecocoon')).toBeInTheDocument();
    expect(screen.getByText('릴스 제목')).toBeInTheDocument();
    expect(screen.getByText('640 × 800')).toBeInTheDocument();
  });

  it('원본도 함께 남긴다', async () => {
    render(<LinkProbe probe={answering({ raw: { thumbnail_url: 'https://x/y.jpg' } })} />);
    await ask();

    // 다듬은 것만 보여주면 우리가 무엇을 버렸는지 알 수 없습니다.
    expect(await screen.findByText(/thumbnail_url/)).toBeInTheDocument();
  });

  it('썸네일을 실제로 그려본다', async () => {
    render(<LinkProbe probe={answering({ found: { thumbnailUrl: 'https://x/y.jpg' } })} />);
    await ask();

    // 값이 왔다는 것과 그림이 뜬다는 것은 다릅니다. 알고 싶은 건 뒤쪽입니다.
    expect(await screen.findByAltText('가져온 썸네일')).toHaveAttribute('src', 'https://x/y.jpg');
  });

  it('만료 시각이 오면 눈에 띄게 알린다', async () => {
    render(
      <LinkProbe
        probe={answering({ found: { expiresAt: '2026-09-01T00:00:00.000Z' } })}
      />,
    );
    await ask();

    // 이게 찍히면 주소만 저장하는 길은 막힌 것입니다.
    expect(await screen.findByText('썸네일 만료')).toBeInTheDocument();
  });

  it('만료가 없으면 그 줄을 그리지 않는다', async () => {
    render(<LinkProbe probe={answering({ found: { authorName: 'someone' } })} />);
    await ask();

    await screen.findByText('someone');
    // 없는 것을 "만료 없음"으로 적으면 확인하지 않은 것을 확인한 것으로 만듭니다.
    expect(screen.queryByText('썸네일 만료')).not.toBeInTheDocument();
  });

  it('거절 사유를 그대로 보여준다', async () => {
    render(<LinkProbe probe={answering({ message: '인스타그램이 거절했어요 (400)' })} />);
    await ask();

    expect(await screen.findByText('인스타그램이 거절했어요 (400)')).toBeInTheDocument();
  });

  it('부르지 못하면 그 사실을 말한다', async () => {
    render(<LinkProbe probe={vi.fn(async () => ({ ok: false as const, message: '닿지 못했어요.' }))} />);
    await ask();

    expect(await screen.findByText('닿지 못했어요.')).toBeInTheDocument();
  });

  it('주소가 비면 부르지 않는다', async () => {
    const probe = answering({});
    render(<LinkProbe probe={probe} />);

    // 결과가 뻔한 요청은 보내지 않습니다.
    expect(screen.getByRole('button', { name: '확인' })).toBeDisabled();
    expect(probe).not.toHaveBeenCalled();
  });

  it('보는 중에는 또 부르지 않는다', async () => {
    const probe = vi.fn(() => new Promise<{ ok: true; value: ProbeReport }>(() => {}));
    render(<LinkProbe probe={probe} />);
    await ask();

    // 반응이 없는 버튼은 반드시 다시 눌립니다.
    expect(screen.getByRole('button', { name: '보는 중…' })).toBeDisabled();
    expect(probe).toHaveBeenCalledTimes(1);
  });
});

/*
 * 게시물 페이지 쪽.
 *
 * oEmbed가 thumbnail_url을 없앤 뒤로 그림이 올 수 있는 곳은 여기뿐입니다.
 */
describe('LinkProbe 게시물 페이지', () => {
  it('페이지에서 온 그림도 그려본다', async () => {
    render(
      <LinkProbe probe={answering({ page: { status: 200, ogImage: 'https://x/og.jpg' } })} />,
    );
    await ask();

    expect(await screen.findByAltText('가져온 썸네일')).toHaveAttribute('src', 'https://x/og.jpg');
    // 어느 길로 온 그림인지가 다음 설계를 가릅니다.
    expect(screen.getByText('게시물 페이지에서 온 그림')).toBeInTheDocument();
  });

  it('oEmbed 것이 있으면 그쪽을 먼저 쓴다', async () => {
    render(
      <LinkProbe
        probe={answering({
          found: { thumbnailUrl: 'https://x/oembed.jpg' },
          page: { status: 200, ogImage: 'https://x/og.jpg' },
        })}
      />,
    );
    await ask();

    expect(await screen.findByAltText('가져온 썸네일')).toHaveAttribute(
      'src',
      'https://x/oembed.jpg',
    );
    expect(screen.getByText('oEmbed에서 온 그림')).toBeInTheDocument();
  });

  it('og:image가 없으면 없다고 붉게 말한다', async () => {
    render(<LinkProbe probe={answering({ page: { status: 200 } })} />);
    await ask();

    // 이게 없으면 자동 썸네일 길이 통째로 막힌 것입니다.
    expect(await screen.findByText('og:image')).toBeInTheDocument();
    expect(screen.getByText('없어요')).toBeInTheDocument();
  });

  it('페이지를 못 열었으면 그렇게 말한다', async () => {
    render(<LinkProbe probe={answering({ page: { status: 0 } })} />);
    await ask();

    // 0을 그대로 보여주면 상태 코드로 읽힙니다.
    expect(await screen.findByText('못 열었어요')).toBeInTheDocument();
  });

  it('로그인 벽이면 알린다', async () => {
    render(<LinkProbe probe={answering({ page: { status: 200, looksLikeLogin: true } })} />);
    await ask();

    expect(await screen.findByText('로그인 벽')).toBeInTheDocument();
  });

  it('받은 글의 앞머리를 보여준다', async () => {
    render(<LinkProbe probe={answering({ page: { status: 200, head: '<html>어쩌고</html>' } })} />);
    await ask();

    // 무엇이 왔는지는 결국 사람이 봐야 압니다.
    expect(await screen.findByText(/어쩌고/)).toBeInTheDocument();
  });
});
