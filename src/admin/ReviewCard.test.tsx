import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CURRENT_PLACE_SCHEMA_VERSION, type Place } from '../shared/place';
import { INITIAL_ATTRIBUTES, INITIAL_CATEGORIES } from '../shared/taxonomy';
import { ReviewCard } from './ReviewCard';

const NOW = new Date('2026-08-03T12:00:00.000Z');

const pending: Place = {
  id: 'dishoom',
  schemaVersion: CURRENT_PLACE_SCHEMA_VERSION,
  name: 'Dishoom Covent Garden',
  address: '12 Upper St Martins Lane, London WC2H 9FB',
  location: { lat: 51.5128, lng: -0.1274 },
  categorySlug: 'restaurant',
  summary: '유모차 끌고 들어가도 아무도 눈치 안 주고, 하이체어도 넉넉해요.',
  attributes: { highChair: true },
  tags: [],
  photos: [],
  status: 'pending',
  createdAt: '2026-08-03T10:00:00.000Z',
  updatedAt: '2026-08-03T10:00:00.000Z',
};

const restaurant = INITIAL_CATEGORIES.find((category) => category.slug === 'restaurant');

const setup = (props: Partial<React.ComponentProps<typeof ReviewCard>> = {}) => {
  const onApprove = vi.fn();
  const onReject = vi.fn();
  const onSkip = vi.fn();
  render(
    <ReviewCard
      place={pending}
      category={restaurant}
      attributes={INITIAL_ATTRIBUTES}
      now={NOW}
      onApprove={onApprove}
      onReject={onReject}
      onSkip={onSkip}
      {...props}
    />,
  );
  return { onApprove, onReject, onSkip };
};

describe('ReviewCard', () => {
  it('영문 이름과 카테고리를 보여준다', () => {
    setup();

    // 한글로 적어 보냈으면 여기서 바로 드러나야 합니다. 길찾기 링크가
    // 이름과 주소로 만들어져서, 한글 이름은 곧 깨진 길찾기입니다.
    expect(screen.getByRole('heading', { name: 'Dishoom Covent Garden' })).toBeInTheDocument();
    expect(screen.getByText(/레스토랑/)).toBeInTheDocument();
  });

  it('추천 이유를 자르지 않고 다 보여준다', () => {
    setup();

    // 광고인지, 근거가 되는 글인지는 끝까지 읽어야 압니다.
    expect(screen.getByText(pending.summary)).toBeInTheDocument();
  });

  it('얼마나 기다렸는지 알려준다', () => {
    setup();

    // 완료 화면이 제출자에게 "보통 하루 안에요"라고 약속했습니다.
    expect(screen.getByText(/2시간 전/)).toBeInTheDocument();
  });

  it('채운 속성만 보여준다', () => {
    setup();

    // 관리자에게 "엘리베이터 모름"은 판단 재료가 아니라 소음입니다.
    const filled = within(screen.getByRole('list')).getAllByRole('listitem');
    expect(filled).toHaveLength(1);
    expect(filled[0]).toHaveTextContent(/하이체어/);
  });

  it('구글 지도 링크에 이름과 주소를 함께 넘긴다', () => {
    setup();

    // 어떤 자동 검사도 "여기가 진짜 그 가게인가"를 대신하지 못합니다.
    const link = screen.getByRole('link', { name: '구글 지도에서 열기' });
    expect(link).toHaveAttribute('href', expect.stringContaining('Dishoom'));
    expect(link).toHaveAttribute('href', expect.stringContaining('WC2H'));
  });

  it('핀 자리 주소를 아직 모르면 그 줄을 그리지 않는다', () => {
    setup();

    expect(screen.getByText('적은 주소')).toBeInTheDocument();
    expect(screen.queryByText('핀 자리')).not.toBeInTheDocument();
  });

  it('적은 주소와 핀 자리를 나란히 보여준다', () => {
    setup({ geocodedAddress: '12 Upper St Martins Ln, London WC2H 9FB, UK' });

    // 지도만 보여주면 런던 지도는 폰에서 대부분 정답처럼 보입니다.
    expect(screen.getByText('핀 자리')).toBeInTheDocument();
    expect(screen.getByText(/12 Upper St Martins Ln/)).toBeInTheDocument();
  });

  it('우편번호 앞자리가 다르면 확인하라고 한다', () => {
    setup({ geocodedAddress: '25 Downham Road, London N1 5AA, UK' });

    // WC2H와 N1. 두 글자만 봐도 다른 동네입니다.
    expect(screen.getByText(/우편번호 앞자리가 서로 달라요/)).toBeInTheDocument();
  });

  it('우편번호가 같으면 아무 말도 하지 않는다', () => {
    setup({ geocodedAddress: '12 Upper St Martins Ln, London WC2H 9FB, UK' });

    expect(screen.queryByText(/우편번호 앞자리가 서로 달라요/)).not.toBeInTheDocument();
  });

  it('우편번호를 못 읽으면 경고하지 않는다', () => {
    setup({ geocodedAddress: 'Somewhere in London' });

    // 근거 없는 경고를 한 번 띄우면 다음부터는 진짜 경고도 안 읽힙니다.
    expect(screen.queryByText(/우편번호 앞자리가 서로 달라요/)).not.toBeInTheDocument();
  });

  it('승인은 한 번에 눌린다', async () => {
    const { onApprove } = setup();

    // 하루에 대부분은 승인입니다. 흔한 길에 마찰을 두지 않습니다.
    await userEvent.click(screen.getByRole('button', { name: '승인' }));

    expect(onApprove).toHaveBeenCalled();
  });

  it('거절은 사유를 고른 뒤에야 전달된다', async () => {
    const { onReject } = setup();

    await userEvent.click(screen.getByRole('button', { name: '거절' }));
    expect(onReject).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole('button', { name: '이미 있는 곳' }));

    // 확인 대화상자 대신입니다. 파괴적인 쪽에만 마찰이 생기고,
    // 그러면서 나중에 쓸모 있는 값이 남습니다.
    expect(onReject).toHaveBeenCalledWith('duplicate');
  });

  it('거절하려다 그만둘 수 있다', async () => {
    const { onReject } = setup();

    await userEvent.click(screen.getByRole('button', { name: '거절' }));
    await userEvent.click(screen.getByRole('button', { name: '취소' }));

    expect(onReject).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: '승인' })).toBeInTheDocument();
  });

  it('판단이 안 서면 미뤄둘 수 있다', async () => {
    const { onSkip } = setup();

    // 승인과 거절만 있으면 판단이 안 서는 건에서 잘못된 판단을 강요당합니다.
    await userEvent.click(screen.getByRole('button', { name: '나중에' }));

    expect(onSkip).toHaveBeenCalled();
  });

  it('화면이 모르는 카테고리여도 무너지지 않는다', () => {
    setup({ category: undefined });

    // 카테고리는 DB가 진실의 출처라 화면이 모르는 값이 먼저 올 수 있습니다.
    expect(screen.getByText(/restaurant/)).toBeInTheDocument();
  });
});
