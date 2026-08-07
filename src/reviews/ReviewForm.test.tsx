import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { INITIAL_CATEGORIES } from '../shared/taxonomy';
import { ReviewForm } from './ReviewForm';
import type { UploadedPhoto } from './uploadPhoto';

const park = INITIAL_CATEGORIES.find((category) => category.slug === 'park');
const good = '물놀이터는 6월 첫 주부터 열었어요. 수건 꼭 챙기세요.';

const uploaded = (path: string): UploadedPhoto => ({
  path,
  width: 1600,
  height: 1200,
  blob: new Blob(['x'], { type: 'image/jpeg' }),
});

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
      upload={async () => uploaded('2026-08/a.jpg')}
      {...props}
    />,
  );
  return { onSubmit, onDone, onCancel };
};

const field = () => screen.getByRole('textbox');

/*
 * jsdom에는 createObjectURL이 없습니다. 없는 채로 두면 미리보기를 그리다
 * 컴포넌트가 통째로 죽는데, 오류가 "textbox를 찾을 수 없다"로 나와서
 * 원인이 사진 쪽이라는 것이 드러나지 않습니다.
 *
 * 한 번만 깔고 되돌리지 않습니다. afterEach에서 되돌리면 그 뒤에 도는
 * 언마운트 정리가 없어진 함수를 부릅니다.
 */
let made = 0;
const madeFrom = vi.fn((_source: Blob) => `blob:미리보기-${(made += 1)}`);

beforeAll(() => {
  URL.createObjectURL = madeFrom as unknown as typeof URL.createObjectURL;
  URL.revokeObjectURL = () => {};
});

beforeEach(() => madeFrom.mockClear());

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

    expect(onSubmit).toHaveBeenCalledWith({ placeId: 'london-fields', body: good, photos: [] });
    expect(onDone).toHaveBeenCalled();
  });

  it('앞뒤 공백을 털어서 보낸다', async () => {
    const { onSubmit } = setup();

    await userEvent.type(field(), `   ${good}   `);
    await userEvent.click(screen.getByRole('button', { name: '보내기' }));

    expect(onSubmit).toHaveBeenCalledWith({ placeId: 'london-fields', body: good, photos: [] });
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

  it('보내기 전에 개인정보처리방침으로 갈 수 있다', () => {
    setup();

    /*
     * 사진이 오가는 화면이라 등록 폼보다 여기가 더 필요합니다. 사진에서
     * 촬영 위치를 떼어낸다는 것도, 얼굴 나온 사진을 승인하지 않는다는 것도
     * 방침에 적혀 있는데 그 사실을 알 길이 여기 말고 없습니다.
     */
    const link = screen.getByRole('link', { name: '개인정보처리방침' });
    expect(link).toHaveAttribute('href', '/privacy');
    expect(link).toHaveAttribute('target', '_blank');
  });

  it('그만두면 부르는 쪽에 알린다', async () => {
    const { onCancel } = setup();

    await userEvent.click(screen.getByRole('button', { name: '그만두기' }));

    expect(onCancel).toHaveBeenCalled();
  });
});

/** 파일 고르기 칸. 화면에는 안 보이고 라벨이 대신 눌립니다. */
const picker = () => document.querySelector('input[type="file"]') as HTMLInputElement;
const pick = (name = 'a.jpg') =>
  userEvent.upload(picker(), new File(['x'], name, { type: 'image/jpeg' }));

describe('ReviewForm 사진', () => {
  it('고른 사진을 올리고 미리보기를 보여준다', async () => {
    const photo = uploaded('2026-08/a.jpg');
    setup({ upload: async () => photo });

    await pick();

    // 고른 파일이 아니라 줄인 결과로 그립니다. 아이폰의 HEIC는 크롬에서
    // 그대로는 안 그려집니다.
    expect(await screen.findByRole('listitem')).toBeInTheDocument();
    expect(screen.getByRole('img')).toHaveAttribute('width', '1600');
    // 줄인 결과로 그려야 합니다. 고른 파일은 HEIC일 수 있고 크롬에서는
    // 그대로 안 그려집니다.
    // 같은 덩어리인지 봅니다. 값만 비교하면 빈 Blob끼리도 같다고 나옵니다.
    expect(madeFrom.mock.calls[0][0]).toBe(photo.blob);
  });

  it('올린 사진의 경로를 후기와 함께 보낸다', async () => {
    const { onSubmit } = setup();

    await pick();
    await userEvent.type(field(), good);
    await userEvent.click(screen.getByRole('button', { name: '보내기' }));

    // 파일이 아니라 경로만 보냅니다. 파일은 이미 저장소로 곧장 갔습니다.
    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({
        photos: [{ path: '2026-08/a.jpg', width: 1600, height: 1200 }],
      }),
    );
  });

  it('사진 없이 글만 보내도 된다', async () => {
    const { onSubmit } = setup();

    await userEvent.type(field(), good);
    await userEvent.click(screen.getByRole('button', { name: '보내기' }));

    // 사진을 요구하면 집에서 떠올리며 쓰는 글이 통째로 막힙니다.
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ photos: [] }));
  });

  it('두 장을 채우면 더 고를 수 없다', async () => {
    let count = 0;
    setup({ upload: async () => uploaded(`2026-08/${(count += 1)}.jpg`) });

    await pick('a.jpg');
    await pick('b.jpg');

    expect(await screen.findAllByRole('listitem')).toHaveLength(2);
    expect(screen.queryByText(/＋ 사진/)).not.toBeInTheDocument();
  });

  it('뺀 사진은 함께 보내지 않는다', async () => {
    const { onSubmit } = setup();

    await pick();
    await userEvent.click(await screen.findByRole('button', { name: '고른 사진 1 빼기' }));
    await userEvent.type(field(), good);
    await userEvent.click(screen.getByRole('button', { name: '보내기' }));

    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ photos: [] }));
  });

  it('사진이 안 올라갔다는 사실은 글을 이어 적어도 남는다', async () => {
    setup({
      upload: async () => {
        throw new Error('사진을 올리지 못했어요. (401)');
      },
    });

    await pick();
    expect(await screen.findByRole('alert')).toHaveTextContent('401');

    await userEvent.type(field(), good);

    /*
     * 한 자리를 나눠 쓰게 했더니 사진이 안 올라간 뒤에 글을 이어 적기만 해도
     * 그 사실이 지워졌습니다. 그러면 사진이 붙은 줄 알고 보내게 되고,
     * 보낸 뒤에는 되돌릴 수도 없습니다.
     */
    expect(screen.getByRole('alert')).toHaveTextContent('401');
  });

  it('사진 올리기가 실패하면 그쪽 문구를 그대로 보여준다', async () => {
    setup({
      upload: async () => {
        throw new Error('이 사진은 읽지 못했어요. 다른 사진으로 해볼까요?');
      },
    });

    await pick();

    // 사용자가 고칠 수 있는 말이라 우리 문구로 덮으면 손해입니다.
    expect(await screen.findByRole('alert')).toHaveTextContent('다른 사진으로');
  });

  it('올리는 동안에는 보낼 수 없다', async () => {
    setup({ upload: () => new Promise(() => {}) });

    await userEvent.type(field(), good);
    await pick();

    // 다 안 올라간 사진의 경로를 붙여 보내면 그림 없는 후기가 승인 줄에 섭니다.
    expect(await screen.findByText(/올리는 중/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '보내기' })).toBeDisabled();
  });

  it('무엇을 찍으면 좋은지 카테고리에 맞게 알려준다', () => {
    setup();

    expect(screen.getByText(park!.photoHint!)).toBeInTheDocument();
  });

  it('다른 집 아이 얼굴을 올리지 말라고 사진 고르기 옆에서 말한다', () => {
    setup();

    // "개인정보" 같은 법률 말투는 안 읽힙니다. 뒷문장이 대안을 주는 것도
    // 중요합니다 — 금지만 하면 "그럼 놀이터 사진은 못 찍나?"에서 멈춥니다.
    expect(screen.getByText(/다른 집 아이 얼굴/)).toBeInTheDocument();
    expect(screen.getByText(/장소가 보이면 충분해요/)).toBeInTheDocument();
  });
});
