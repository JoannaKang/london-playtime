import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PhotoLightbox } from './PhotoLightbox';

const photos = [
  { url: 'https://x/a.jpg', alt: 'London Fields Playground 사진 1' },
  { url: 'https://x/b.jpg', alt: 'London Fields Playground 사진 2' },
];

const setup = (props: Partial<Parameters<typeof PhotoLightbox>[0]> = {}) => {
  const onClose = vi.fn();
  render(<PhotoLightbox photos={photos} onClose={onClose} {...props} />);
  return { onClose };
};

describe('PhotoLightbox', () => {
  it('시트와 달리 진짜 모달이라고 알린다', () => {
    setup();

    /*
     * 장소 시트에는 aria-modal을 안 붙였습니다. 뒤의 지도를 계속 보라고
     * 만든 형태라 모달이라고 하면 거짓말이기 때문입니다. 여기는 화면을
     * 통째로 덮고 뒤는 아무것도 할 수 없어서 반대입니다.
     */
    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(dialog).toHaveAccessibleName();
  });

  it('부모 안이 아니라 body에 그린다', () => {
    const { container } = render(
      <div style={{ overflow: 'auto' }}>
        <PhotoLightbox photos={photos} onClose={vi.fn()} />
      </div>,
    );

    /*
     * 이 화면은 후기 목록 안에서 열리고, 그 목록은 장소 시트 안에 있습니다.
     * 시트는 overflow-y: auto에 모서리가 둥근 스크롤 상자라, 그 안에서는
     * position: fixed도 시트 박스에 잘립니다. 실제로 폰에서 라이트박스가
     * 시트 크기로 갇혀 닫기 버튼이 화면 밖에 있었습니다 -- 열면 빠져나올
     * 수가 없었습니다.
     *
     * 화면 전체를 덮어야 하는 것을 남의 스크롤 상자 안에 두면 안 됩니다.
     * jsdom에는 잘림이 없어서 이 테스트가 확인할 수 있는 것은 "어디에
     * 그리는가" 하나뿐이고, 그게 고친 지점입니다.
     */
    const dialog = screen.getByRole('dialog');
    expect(dialog.parentElement).toBe(document.body);
    expect(container).not.toContainElement(dialog);
  });

  it('열면 닫기 버튼에 포커스를 둔다', () => {
    setup();

    // 여기서 탈출하는 방법이 이 화면에서 가장 먼저 알아야 할 것입니다.
    expect(screen.getByRole('button', { name: '닫기' })).toHaveFocus();
  });

  it('누른 사진부터 보여준다', () => {
    setup({ index: 1 });

    expect(screen.getByRole('img')).toHaveAttribute('src', 'https://x/b.jpg');
    expect(screen.getByText('2 / 2')).toBeInTheDocument();
  });

  it('없는 번호로 열어도 화면이 비지 않는다', () => {
    setup({ index: 9 });

    expect(screen.getByRole('img')).toHaveAttribute('src', 'https://x/a.jpg');
  });

  it('앞뒤로 넘길 수 있다', async () => {
    setup();

    await userEvent.click(screen.getByRole('button', { name: '다음' }));
    expect(screen.getByRole('img')).toHaveAttribute('src', 'https://x/b.jpg');

    await userEvent.click(screen.getByRole('button', { name: '이전' }));
    expect(screen.getByRole('img')).toHaveAttribute('src', 'https://x/a.jpg');
  });

  it('끝에서는 버튼이 사라지지 않고 꺼진다', async () => {
    setup();

    /*
     * 사라지면 옆 버튼이 그 자리로 밀려와서, 방금 "다음"이 있던 곳을
     * 누르면 "이전"이 눌립니다.
     */
    expect(screen.getByRole('button', { name: '이전' })).toBeDisabled();

    await userEvent.click(screen.getByRole('button', { name: '다음' }));
    expect(screen.getByRole('button', { name: '다음' })).toBeDisabled();
  });

  it('방향키로도 넘긴다', async () => {
    setup();

    await userEvent.keyboard('{ArrowRight}');
    expect(screen.getByRole('img')).toHaveAttribute('src', 'https://x/b.jpg');

    await userEvent.keyboard('{ArrowLeft}');
    expect(screen.getByRole('img')).toHaveAttribute('src', 'https://x/a.jpg');
  });

  it('끝에서 더 밀어도 되감기지 않는다', async () => {
    setup();

    await userEvent.keyboard('{ArrowLeft}');

    /*
     * 버튼은 꺼져 있지만 방향키는 그 자리를 지나갑니다. 되감기면 두 장뿐인
     * 화면에서 첫 장과 마지막 장이 왔다 갔다 하는 것으로만 보여서, 지금
     * 어디인지 알 수 없습니다.
     */
    expect(screen.getByRole('img')).toHaveAttribute('src', 'https://x/a.jpg');
    expect(screen.getByText('1 / 2')).toBeInTheDocument();
  });

  it('한 장뿐이면 넘기는 자리를 만들지 않는다', () => {
    setup({ photos: [photos[0]] });

    // 눌러도 아무 일도 안 나는 버튼을 두느니 없는 편이 낫습니다.
    expect(screen.queryByRole('button', { name: '다음' })).not.toBeInTheDocument();
    expect(screen.queryByText('1 / 1')).not.toBeInTheDocument();
  });

  it('닫기로 닫는다', async () => {
    const { onClose } = setup();

    await userEvent.click(screen.getByRole('button', { name: '닫기' }));

    expect(onClose).toHaveBeenCalled();
  });

  it('Esc로도 닫는다', async () => {
    const { onClose } = setup();

    await userEvent.keyboard('{Escape}');

    expect(onClose).toHaveBeenCalled();
  });

  it('바깥을 누르면 닫는다', async () => {
    const { onClose } = setup();

    await userEvent.click(screen.getByRole('dialog'));

    expect(onClose).toHaveBeenCalled();
  });

  it('사진을 눌러도 닫히지 않는다', async () => {
    const { onClose } = setup();

    /*
     * 크게 보려고 연 화면에서 사진을 만지는 것은 자연스러운 손짓입니다.
     * 그때마다 닫히면 다시 열어야 합니다.
     */
    await userEvent.click(screen.getByRole('img'));

    expect(onClose).not.toHaveBeenCalled();
  });

  it('탭이 바깥으로 새지 않는다', async () => {
    render(
      <>
        <button type="button">뒤에 있는 버튼</button>
        <PhotoLightbox photos={photos} onClose={vi.fn()} />
      </>,
    );

    /*
     * 가두지 않으면 낭독기 사용자는 Tab을 눌러 보이지도 않는 뒤쪽 버튼들을
     * 훑게 되고, 자기가 어디 있는지 알 방법이 없습니다.
     */
    const inside = ['닫기', '이전', '다음'];
    for (const name of [...inside, ...inside]) {
      await userEvent.tab();
      void name;
    }

    expect(screen.getByRole('button', { name: '뒤에 있는 버튼' })).not.toHaveFocus();
    expect(screen.getByRole('dialog')).toContainElement(document.activeElement as HTMLElement);
  });

  it('닫으면 열었던 자리로 포커스를 돌려놓는다', async () => {
    const Host = ({ open }: { open: boolean }) => (
      <>
        <button type="button">사진 1</button>
        {open && <PhotoLightbox photos={photos} onClose={vi.fn()} />}
      </>
    );

    const view = render(<Host open={false} />);
    screen.getByRole('button', { name: '사진 1' }).focus();
    view.rerender(<Host open />);
    view.rerender(<Host open={false} />);

    // 안 돌려놓으면 포커스가 body로 떨어져서, 닫은 뒤 Tab을 누르면 화면 맨
    // 위부터 다시 훑어야 합니다.
    expect(screen.getByRole('button', { name: '사진 1' })).toHaveFocus();
  });
});
