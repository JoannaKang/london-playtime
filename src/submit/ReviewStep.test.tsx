import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { PlaceDraft } from '../shared/placeDraft';
import { INITIAL_ATTRIBUTES, INITIAL_CATEGORIES } from '../shared/taxonomy';
import { ReviewStep } from './ReviewStep';

const filled: PlaceDraft = {
  location: { lat: 51.5296, lng: -0.0553 },
  address: 'E2 9PA',
  name: 'Young V&A',
  categorySlug: 'museum',
  summary: '아이가 직접 만지고 놀 수 있는 전시가 많아요.',
  link: '',
  attributes: { changingTable: true, durationMinutes: 120 },
};

const setup = (draft: Partial<PlaceDraft> = {}) => {
  const onEdit = vi.fn();
  render(
    <ReviewStep
      draft={{ ...filled, ...draft }}
      categories={INITIAL_CATEGORIES}
      definitions={INITIAL_ATTRIBUTES}
      onEdit={onEdit}
    />,
  );
  return onEdit;
};

describe('ReviewStep', () => {
  it('적은 것을 전부 보여준다', () => {
    setup();

    expect(screen.getByText('Young V&A')).toBeInTheDocument();
    expect(screen.getByText('뮤지엄·갤러리')).toBeInTheDocument();
    expect(screen.getByText('아이가 직접 만지고 놀 수 있는 전시가 많아요.')).toBeInTheDocument();
    expect(screen.getByText('E2 9PA')).toBeInTheDocument();
  });

  it('좌표 대신 주소가 어디서 왔는지 말한다', () => {
    /*
     * 여기가 마지막으로 되돌릴 기회입니다. 그런데 좌표를 다섯 자리로
     * 적어두면 런던 부모가 그 숫자로 검증할 수 있는 것이 없습니다.
     * 실제로 이 화면의 픽스처가 주소와 5.3km 어긋난 좌표를 몇 세션 동안
     * 싣고 있었는데 아무도 눈치채지 못했습니다.
     */
    setup({ addressFromSearch: true });

    expect(screen.queryByText(/51\.52960/)).not.toBeInTheDocument();
    expect(screen.getByText('구글에서 찾은 주소예요.')).toBeInTheDocument();
  });

  it('직접 적은 주소는 지도를 한 번 보라고 한다', () => {
    // 구글이 찾아준 값은 핀과 함께 한 번에 와서 둘이 어긋날 수 없지만,
    // 직접 적은 값은 어긋날 수 있습니다. 사람이 할 수 있는 확인이 다릅니다.
    setup({ addressFromSearch: false });

    expect(screen.getByText(/핀이 그 자리인지 지도에서 한 번 봐주세요/)).toBeInTheDocument();
  });

  it('속성을 조회 화면과 같은 말로 보여준다', () => {
    setup();

    // 여기서 따로 문장을 만들면, 승인 뒤 지도에서 볼 모습과 지금 보는 모습이
    // 달라집니다. 확인 화면이 확인해주지 못하는 셈입니다.
    expect(screen.getByText('2시간쯤')).toBeInTheDocument();
    expect(screen.getByText('있음')).toBeInTheDocument();
  });

  it('카테고리에 없는 속성은 보여주지 않는다', () => {
    setup({ attributes: { ...filled.attributes, highChair: true } });

    // 하이체어는 식당·카페 것입니다. 확인 화면에 뜨면 저장될 것처럼 보입니다.
    expect(screen.queryByText('하이체어')).not.toBeInTheDocument();
  });

  it('안 채운 것이 잘못이 아니라고 말한다', () => {
    setup({ attributes: {} });

    // 여기서 채우라고 하면 앞 단계의 "빈칸도 정보예요"를 뒤집는 셈입니다.
    expect(screen.getByText(/이대로 보내도 괜찮아요/)).toBeInTheDocument();
  });

  it('위치를 아직 안 정했으면 그렇다고 말한다', () => {
    setup({ location: null });

    expect(screen.getByText(/위치를 아직 안 정했어요/)).toBeInTheDocument();
  });

  it('고치기를 누르면 그 단계로 돌려보낸다', async () => {
    const onEdit = setup();

    await userEvent.click(screen.getByRole('button', { name: /고치기: 왜 좋았나요/ }));
    expect(onEdit).toHaveBeenCalledWith('basics');

    await userEvent.click(screen.getByRole('button', { name: /고치기: 시설 정보/ }));
    expect(onEdit).toHaveBeenCalledWith('attributes');
  });

  it('어느 항목의 고치기인지 들어서 알 수 있다', () => {
    setup();

    // 화면을 안 보는 사람에게 "고치기" 넷이 똑같이 들리면 고를 수 없습니다.
    const names = screen
      .getAllByRole('button')
      .map((button) => button.getAttribute('aria-label'));
    expect(new Set(names).size).toBe(names.length);
    expect(names).toContain('고치기: 위치');
  });

  it('카테고리 정의가 내려갔어도 무엇을 골랐는지 보여준다', () => {
    render(
      <ReviewStep
        draft={filled}
        categories={[]}
        definitions={INITIAL_ATTRIBUTES}
        onEdit={vi.fn()}
      />,
    );

    // 빈칸보다는 코드값이라도 낫습니다.
    expect(screen.getByText('museum')).toBeInTheDocument();
  });

  it('적은 링크를 보여준다', () => {
    setup({ link: 'https://www.instagram.com/reel/Abc/' });

    // 무엇을 보내는지 한 화면에서 보는 자리입니다. 빠지면 확인이 안 됩니다.
    expect(screen.getByText('https://www.instagram.com/reel/Abc/')).toBeInTheDocument();
  });

  it('안 적었으면 링크 줄을 그리지 않는다', () => {
    setup({ link: '' });

    // "링크: 없음"을 보여주면 빠뜨린 것처럼 읽힙니다. 선택 항목은
    // 비어 있는 것이 정상입니다.
    expect(screen.queryByText('링크')).not.toBeInTheDocument();
  });
});
