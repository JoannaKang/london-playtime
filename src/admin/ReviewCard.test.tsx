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

  const card = (extra: Partial<React.ComponentProps<typeof ReviewCard>>) => (
    <ReviewCard
      place={pending}
      category={restaurant}
      attributes={INITIAL_ATTRIBUTES}
      now={NOW}
      onApprove={onApprove}
      onReject={onReject}
      onSkip={onSkip}
      {...props}
      {...extra}
    />
  );

  const view = render(card({}));

  // 큐가 같은 컴포넌트에 다음 제출을 넣는 상황을 흉내냅니다. key를 주지
  // 않는 것이 핵심입니다 — 카드가 스스로 정리하는지 보려는 것입니다.
  const rerender = (extra: Partial<React.ComponentProps<typeof ReviewCard>>) =>
    view.rerender(card(extra));

  return { onApprove, onReject, onSkip, rerender };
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

  it('상대 시각 뒤에 절대 시각을 남긴다', () => {
    setup();

    // "2시간 전"은 보는 시점에 따라 달라지는 값입니다.
    expect(screen.getByText('2시간 전')).toHaveAttribute('datetime', pending.createdAt);
  });

  it('이름을 한 번만 읽어준다', () => {
    setup();

    // aria-label로 같은 문자열을 또 쓰면 낭독에서 이름이 두 번 읽힙니다.
    expect(screen.getByRole('article', { name: 'Dishoom Covent Garden' })).toBeInTheDocument();
  });

  it('채운 속성만 보여준다', () => {
    setup();

    // 관리자에게 "엘리베이터 모름"은 판단 재료가 아니라 소음입니다.
    const filled = within(screen.getByRole('list')).getAllByRole('listitem');
    expect(filled).toHaveLength(1);
    expect(filled[0]).toHaveTextContent(/하이체어/);
  });

  it('몇 개 중 몇 개를 채웠는지 알려준다', () => {
    setup();

    // 7개 중 1개와 3개 중 3개를 구분해야 "정보가 부족함" 판정이
    // 감이 아니라 판단이 됩니다.
    expect(screen.getByText(/시설 정보 \d+개 중 1개/)).toBeInTheDocument();
  });

  it('하나도 안 채웠어도 그 사실을 보여준다', () => {
    setup({ place: { ...pending, attributes: {} } });

    // 폼이 "채운 것이 없어요, 이대로 보내도 괜찮아요"라고 명시적으로
    // 허용합니다. 흔한 정상 경로가 화면에서 사라지면 안 됩니다.
    expect(screen.getByText(/시설 정보 \d+개 중 0개/)).toBeInTheDocument();
    expect(screen.queryByRole('list')).not.toBeInTheDocument();
  });

  it('여러 개를 나열한 값은 알약에 욱여넣지 않는다', () => {
    setup({ place: { ...pending, attributes: { ageBands: ['baby', 'toddler'] } } });

    // "적합 연령"을 넷 다 고르면 390px에서 세 줄짜리 알약이 됩니다.
    const [item] = within(screen.getByRole('list')).getAllByRole('listitem');
    expect(item).toHaveAttribute('data-span', 'full');
    expect(item).toHaveTextContent('적합 연령');
  });

  it('가게를 찾는 링크는 이름과 주소로 연다', () => {
    setup();

    const link = screen.getByRole('link', { name: /이 가게 찾기/ });
    expect(link).toHaveAttribute('href', expect.stringContaining('Dishoom'));
    expect(link).toHaveAttribute('href', expect.stringContaining('WC2H'));
  });

  it('핀을 확인하는 링크는 좌표로 연다', () => {
    setup();

    // 이름 검색은 "핀이 거기 맞나"를 영영 답하지 못합니다. 게다가 폼이
    // 우편번호만 적어도 된다고 안내해서, 이름과 우편번호가 어긋난 바로 그
    // 상황에서 이름 검색은 엉뚱한 곳을 엽니다.
    const link = screen.getByRole('link', { name: /핀 자리 열기/ });
    expect(link).toHaveAttribute('href', expect.stringContaining('51.5128,-0.1274'));
  });

  it('새 창에서 열린다고 미리 알려준다', () => {
    setup();

    expect(screen.getByRole('link', { name: '이 가게 찾기 (새 창에서 열림)' })).toBeInTheDocument();
  });

  it('핀 자리를 아직 모르면 대조하지 못했다고 말한다', () => {
    setup();

    // 침묵하면 관리자가 "기계가 확인해서 통과시켰다"로 읽습니다.
    expect(screen.queryByText('핀 자리')).not.toBeInTheDocument();
    expect(screen.getByText(/아직 대조하지 못했어요/)).toBeInTheDocument();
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

  it('어느 줄이 문제인지 색 말고 글자로도 말한다', () => {
    setup({ geocodedAddress: '25 Downham Road, London N1 5AA, UK' });

    // 칠한 색과 상자 바탕의 휘도 차가 1.02:1이라 햇빛 아래에서도,
    // 흑백에서도, 화면 낭독에서도 사라집니다.
    expect(screen.getByText('확인 필요')).toBeInTheDocument();
  });

  it('문제가 있는 줄과 그 설명을 이어준다', () => {
    setup({ geocodedAddress: '25 Downham Road, London N1 5AA, UK' });

    // 낭독에서 "핀 자리: 25 Downham Road… 우편번호 앞자리가…"로 이어져야
    // 그 문단이 어느 줄을 가리키는지 알 수 있습니다.
    const value = screen.getByText(/25 Downham Road/);
    expect(value).toHaveAccessibleDescription(/우편번호 앞자리가 서로 달라요/);
  });

  it('우편번호가 같으면 아무 말도 하지 않는다', () => {
    setup({ geocodedAddress: '12 Upper St Martins Ln, London WC2H 9FB, UK' });

    // 대조가 통과했을 때만 침묵합니다.
    expect(screen.getByText('핀 자리')).toBeInTheDocument();
    expect(screen.queryByText(/확인해주세요/)).not.toBeInTheDocument();
    expect(screen.queryByText('확인 필요')).not.toBeInTheDocument();
  });

  it('우편번호를 못 읽으면 통과가 아니라 대조 실패라고 말한다', () => {
    setup({ geocodedAddress: 'Somewhere in London' });

    // 근거 없는 경고를 띄우지는 않되, 검사했다고 착각하게 두지도 않습니다.
    expect(screen.getByText(/읽지 못해 대조하지 못했어요/)).toBeInTheDocument();
    expect(screen.queryByText('확인 필요')).not.toBeInTheDocument();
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

  it('사유를 고르라고 눈에 보이게 말한다', async () => {
    setup();

    await userEvent.click(screen.getByRole('button', { name: '거절' }));

    // aria-label만 있으면 보조기술 전용입니다. 눈으로 보는 사람에게는
    // 알약 셋이 예고 없이 나타납니다.
    expect(screen.getByText('왜 거절하나요?')).toBeInTheDocument();
    expect(screen.getByRole('group', { name: '왜 거절하나요?' })).toBeInTheDocument();
  });

  it('거절로 넘어가면 포커스를 사유 묶음으로 옮긴다', async () => {
    setup();

    await userEvent.click(screen.getByRole('button', { name: '거절' }));

    // 방금 누른 버튼이 사라지면 포커스가 body로 떨어집니다. 키보드로는
    // Tab을 처음부터 다시 돌려야 하고, 낭독으로는 화면이 바뀐 줄도 모릅니다.
    expect(screen.getByRole('group', { name: '왜 거절하나요?' })).toHaveFocus();
  });

  it('취소하면 포커스를 거절 버튼으로 되돌린다', async () => {
    setup();

    await userEvent.click(screen.getByRole('button', { name: '거절' }));
    await userEvent.click(screen.getByRole('button', { name: '취소' }));

    expect(screen.getByRole('button', { name: '거절' })).toHaveFocus();
  });

  it('다음 제출로 넘어가면 사유 화면을 접는다', async () => {
    const { rerender, onReject } = setup();

    await userEvent.click(screen.getByRole('button', { name: '거절' }));
    rerender({ place: { ...pending, id: 'other', name: 'Towpath Café' } });

    // 사유 화면이 뜬 채로 다음 카드가 들어오면, 새 제출을 보지도 않고
    // 거절할 수 있습니다. 부모가 key를 주면 풀리지만 그건 암묵 계약입니다.
    expect(screen.getByRole('button', { name: '승인' })).toBeInTheDocument();
    expect(screen.queryByText('왜 거절하나요?')).not.toBeInTheDocument();
    expect(onReject).not.toHaveBeenCalled();
  });

  it('보내는 중에는 두 번 눌리지 않는다', async () => {
    const { onApprove, onSkip } = setup({ sending: true });

    // 한 손으로 훑다 손가락이 두 번 닿으면 두 번 갑니다.
    await userEvent.click(screen.getByRole('button', { name: '보내는 중…' }));
    await userEvent.click(screen.getByRole('button', { name: '나중에' }));

    expect(onApprove).not.toHaveBeenCalled();
    expect(onSkip).not.toHaveBeenCalled();
  });

  it('보내는 중에도 무엇을 눌렀는지 보여준다', () => {
    setup({ sending: true });

    // 통째로 감추면 방금 무엇을 눌렀는지 알 수 없게 됩니다.
    expect(screen.getByRole('button', { name: '보내는 중…' })).toBeDisabled();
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
