import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { INITIAL_CATEGORIES } from '../shared/taxonomy';
import { ReviewForm } from './ReviewForm';

const park = INITIAL_CATEGORIES.find((category) => category.slug === 'park');
const good = '물놀이터는 6월 첫 주부터 열었어요. 수건 꼭 챙기세요.';

const setup = (props: Partial<Parameters<typeof ReviewForm>[0]> = {}) => {
  const onSubmit = vi.fn(async () => ({ ok: true as const }));
  const onDone = vi.fn();
  const onCancel = vi.fn();
  render(
    <ReviewForm
      placeId="london-fields"
      placeName="London Fields Playground"
      category={park}
      onSubmit={onSubmit}
      onCancel={onCancel}
      onDone={onDone}
      {...props}
    />,
  );
  return { onSubmit, onDone, onCancel };
};

const field = () => screen.getByRole('textbox');

describe('ReviewForm', () => {
  it('어느 장소에 쓰는지 보여준다', () => {
    setup();

    // 목록에서 열었는지 지도에서 열었는지 잊은 채로 쓰는 경우가 있습니다.
    expect(screen.getByRole('heading', { name: 'London Fields Playground' })).toBeInTheDocument();
  });

  it('그 카테고리에서만 말이 되는 예시를 칸 안에 둔다', () => {
    setup();

    // 공원에서 키즈 메뉴를 예로 들면 도움이 아니라 이 서비스가 여기를
    // 모른다는 증거가 됩니다.
    expect(field()).toHaveAttribute('placeholder', park!.reviewExample);
  });

  it('적은 글을 장소와 함께 보낸다', async () => {
    const { onSubmit, onDone } = setup();

    await userEvent.type(field(), good);
    await userEvent.click(screen.getByRole('button', { name: '보내기' }));

    expect(onSubmit).toHaveBeenCalledWith({ placeId: 'london-fields', body: good });
    expect(onDone).toHaveBeenCalled();
  });

  it('앞뒤 공백을 털어서 보낸다', async () => {
    const { onSubmit } = setup();

    await userEvent.type(field(), `   ${good}   `);
    await userEvent.click(screen.getByRole('button', { name: '보내기' }));

    expect(onSubmit).toHaveBeenCalledWith({ placeId: 'london-fields', body: good });
  });

  it('아무것도 안 적었으면 보낼 수 없다', () => {
    setup();

    // 빈 요청을 서버까지 보내고 거절당하느니 여기서 막습니다.
    expect(screen.getByRole('button', { name: '보내기' })).toBeDisabled();
  });

  it('너무 짧으면 왕복을 기다리지 않고 바로 말해준다', async () => {
    const { onSubmit } = setup();

    await userEvent.type(field(), '좋아요');
    await userEvent.click(screen.getByRole('button', { name: '보내기' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('조금만 더');
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('링크가 들어가면 후기라는 이름으로 막는다', async () => {
    const { onSubmit } = setup();

    await userEvent.type(field(), '예약은 www.mycafe.co.uk 에서 하세요 정말 좋아요');
    await userEvent.click(screen.getByRole('button', { name: '보내기' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('후기');
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('고치기 시작하면 오류를 내린다', async () => {
    setup();

    await userEvent.type(field(), '좋아요');
    await userEvent.click(screen.getByRole('button', { name: '보내기' }));
    expect(await screen.findByRole('alert')).toBeInTheDocument();

    await userEvent.type(field(), ' 그늘이 넓어서 오래 있기 좋아요.');

    // 다 고쳤는데 빨간 글씨가 남아 있으면 뭘 더 해야 하는지 알 수 없습니다.
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('보내기에 실패해도 적은 내용을 지우지 않는다', async () => {
    const { onDone } = setup({
      onSubmit: vi.fn(async () => ({ ok: false as const, message: '연결이 끊겼어요.' })),
    });

    await userEvent.type(field(), good);
    await userEvent.click(screen.getByRole('button', { name: '보내기' }));

    // 다시 쓰라고 하면 아무도 다시 안 씁니다.
    expect(await screen.findByRole('alert')).toHaveTextContent('연결이 끊겼어요.');
    expect(field()).toHaveValue(good);
    expect(onDone).not.toHaveBeenCalled();
  });

  it('우리 응답이 아닐 때만 원인을 덧붙인다', async () => {
    setup({
      onSubmit: vi.fn(async () => ({
        ok: false as const,
        message: '보내지 못했어요.',
        detail: 'HTTP 502',
      })),
    });

    await userEvent.type(field(), good);
    await userEvent.click(screen.getByRole('button', { name: '보내기' }));

    // 폰에는 개발자 콘솔이 없어서 화면이 유일한 창구입니다.
    expect(await screen.findByRole('alert')).toHaveTextContent('HTTP 502');
  });

  it('남은 글자는 끝에서만 알려준다', async () => {
    setup();

    await userEvent.type(field(), good);
    // 처음부터 세면 300자를 채워야 하는 것처럼 읽혀서, 두 문장이면 충분한
    // 사람이 쓸 말을 지어내게 됩니다.
    expect(screen.queryByText(/남았어요/)).not.toBeInTheDocument();

    await userEvent.clear(field());
    await userEvent.paste('가'.repeat(285));
    expect(screen.getByText('15자 남았어요')).toBeInTheDocument();
  });

  it('되돌릴 수 없다는 사실을 보내기 전에 말한다', () => {
    setup();

    // 익명이라 쓴 사람도 못 지웁니다. 숨기고 받으면 나중에 늦습니다.
    expect(screen.getByText(/지울 수 없고/)).toBeInTheDocument();
    expect(screen.getByText(/이름은 남지 않아요/)).toBeInTheDocument();
  });

  it('그만두면 부르는 쪽에 알린다', async () => {
    const { onCancel } = setup();

    await userEvent.click(screen.getByRole('button', { name: '그만두기' }));

    expect(onCancel).toHaveBeenCalled();
  });
});
