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

describe('ReviewCard 고치기', () => {
  const ok = async () => ({ ok: true });

  /** 고치기 화면까지 들어간 상태로 시작합니다. */
  const open = async (onRevise = vi.fn(ok)) => {
    const rest = setup({ onRevise });
    await userEvent.click(screen.getByRole('button', { name: '고치기' }));
    return { onRevise, ...rest };
  };

  it('고칠 방법을 주지 않으면 버튼도 없다', () => {
    setup();

    // 눌러도 아무 일이 안 일어나는 버튼은 고장과 구분되지 않습니다.
    expect(screen.queryByRole('button', { name: '고치기' })).not.toBeInTheDocument();
  });

  it('지금 값이 칸에 들어 있다', async () => {
    await open();

    // 빈 칸으로 시작하면 오타 한 글자를 고치려고 전부 다시 칩니다.
    expect(screen.getByLabelText('장소 이름')).toHaveValue('Dishoom Covent Garden');
    expect(screen.getByLabelText('주소')).toHaveValue('12 Upper St Martins Lane, London WC2H 9FB');
    expect(screen.getByLabelText('추천 이유')).toHaveValue(pending.summary);
  });

  it('고친 값을 보낸다', async () => {
    const { onRevise } = await open();

    await userEvent.clear(screen.getByLabelText('장소 이름'));
    await userEvent.type(screen.getByLabelText('장소 이름'), 'Dishoom Covent Garden ');
    await userEvent.click(screen.getByRole('button', { name: '저장' }));

    // 앞뒤 공백은 털어서 보냅니다. 붙은 채로 저장되면 구글 지도 딥링크와
    // 중복 판별이 어긋납니다.
    expect(onRevise).toHaveBeenCalledWith({
      name: 'Dishoom Covent Garden',
      address: '12 Upper St Martins Lane, London WC2H 9FB',
      summary: pending.summary,
      // 핀을 안 건드렸으면 지금 자리를 그대로 보냅니다. 안 보내면
      // 서버가 "안 바뀌었다"를 짐작해야 합니다.
      lat: pending.location.lat,
      lng: pending.location.lng,
    });
  });

  it('저장하면 판정 화면으로 돌아온다', async () => {
    await open();
    await userEvent.click(screen.getByRole('button', { name: '저장' }));

    // 고치기와 승인은 다른 동작입니다. 고쳤다고 판정이 끝나지 않습니다.
    expect(await screen.findByRole('button', { name: '승인' })).toBeInTheDocument();
  });

  it('빈 이름은 보내지 않고 칸 옆에 말한다', async () => {
    const { onRevise } = await open();

    await userEvent.clear(screen.getByLabelText('장소 이름'));
    await userEvent.click(screen.getByRole('button', { name: '저장' }));

    // 등록 폼과 같은 함수라 두 화면의 답이 어긋날 수 없습니다.
    expect(screen.getByText('장소 이름이 필요해요.')).toBeInTheDocument();
    expect(screen.getByLabelText('장소 이름')).toHaveAttribute('aria-invalid', 'true');
    expect(onRevise).not.toHaveBeenCalled();
  });

  it('저장에 실패하면 적은 것을 그대로 두고 이유를 말한다', async () => {
    const onRevise = vi.fn(async () => ({ ok: false, message: '이 건은 이미 처리했어요.' }));
    await open(onRevise);

    await userEvent.type(screen.getByLabelText('주소'), ', UK');
    await userEvent.click(screen.getByRole('button', { name: '저장' }));

    // 닫아버리면 방금 적은 것이 사라지고 화면은 옛 값을 보여줍니다.
    // 저장된 것처럼 보이는 실패가 가장 나쁩니다.
    expect(await screen.findByRole('alert')).toHaveTextContent('이 건은 이미 처리했어요.');
    expect(screen.getByLabelText('주소')).toHaveValue(
      '12 Upper St Martins Lane, London WC2H 9FB, UK',
    );
  });

  it('그만두면 고치던 것을 버린다', async () => {
    await open();

    await userEvent.type(screen.getByLabelText('장소 이름'), ' 오타');
    await userEvent.click(screen.getByRole('button', { name: '그만두기' }));
    await userEvent.click(screen.getByRole('button', { name: '고치기' }));

    expect(screen.getByLabelText('장소 이름')).toHaveValue('Dishoom Covent Garden');
  });

  it('그만두면 눌렀던 자리로 포커스가 돌아온다', async () => {
    await open();
    await userEvent.click(screen.getByRole('button', { name: '그만두기' }));

    // 사라진 버튼에 포커스가 남으면 키보드로는 Tab을 처음부터 돌려야 하고
    // 화면 낭독으로는 화면이 바뀐 사실 자체를 모릅니다.
    expect(screen.getByRole('button', { name: '고치기' })).toHaveFocus();
  });

  it('다음 제출로 넘어가면 고치던 화면을 접는다', async () => {
    const { rerender } = await open();

    await userEvent.type(screen.getByLabelText('장소 이름'), ' 오타');
    rerender({ place: { ...pending, id: 'other', name: 'Toconoco' } });

    // 접지 않으면 앞 제출에 적던 이름이 다음 제출의 칸에 남습니다.
    // 그대로 저장하면 남의 장소에 앞사람 이름이 붙습니다.
    expect(screen.queryByLabelText('장소 이름')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Toconoco' })).toBeInTheDocument();
  });

  it('보내는 중에는 저장도 그만두기도 다시 눌리지 않는다', async () => {
    const { rerender } = await open();

    // 한 손으로 훑다 손가락이 두 번 닿으면 두 번 갑니다. 눌린 것은 보이게
    // 두되 다시 눌리지는 않게 합니다.
    rerender({ sending: true });

    expect(screen.getByRole('button', { name: '보내는 중…' })).toBeDisabled();
    expect(screen.getByRole('button', { name: '그만두기' })).toBeDisabled();
  });

  it('고치는 중에도 핀 자리를 함께 보여준다', async () => {
    setup({ onRevise: vi.fn(ok), geocodedAddress: 'Belvedere Rd, London SE1 7GQ, UK' });
    await userEvent.click(screen.getByRole('button', { name: '고치기' }));

    // 무엇에 맞춰 고치는지가 화면에 없으면 기억으로 옮겨 적게 됩니다.
    expect(screen.getByText(/Belvedere Rd/)).toBeInTheDocument();
  });
});

describe('ReviewCard 핀 다시 찾기', () => {
  const HERE = { lat: 51.5128, lng: -0.1274 };
  const THERE = { lat: 51.5008, lng: -0.1109 };

  const finder = (place = { name: 'Dishoom Covent Garden', address: '12 Upper St Martins Ln, London WC2H 9FB, UK', location: THERE }) =>
    vi.fn(async () => ({ ok: true as const, place }));

  const open = async (findPlace?: ReturnType<typeof finder>) => {
    const onRevise = vi.fn(async () => ({ ok: true }));
    setup({ onRevise, findPlace });
    await userEvent.click(screen.getByRole('button', { name: '고치기' }));
    return { onRevise, findPlace };
  };

  const research = () =>
    userEvent.click(screen.getByRole('button', { name: '이름과 주소로 핀 다시 찾기' }));

  it('찾는 방법을 주지 않으면 버튼도 없다', async () => {
    await open();

    expect(
      screen.queryByRole('button', { name: '이름과 주소로 핀 다시 찾기' }),
    ).not.toBeInTheDocument();
  });

  it('이름과 주소를 함께 보내 찾는다', async () => {
    const findPlace = finder();
    await open(findPlace);

    await research();

    // 이름만 보내면 같은 상호의 다른 지점이 나옵니다. 런던 체인은
    // 주소를 함께 줘야 지금 고치는 그 지점이 나옵니다.
    expect(findPlace).toHaveBeenCalledWith(
      'Dishoom Covent Garden 12 Upper St Martins Lane, London WC2H 9FB',
    );
  });

  it('찾은 것을 보여주기만 하고 옮기지는 않는다', async () => {
    const { onRevise } = await open(finder());

    await research();
    await userEvent.click(screen.getByRole('button', { name: '저장' }));

    // 구글이 아는 좌표가 가게 정문이 아닐 수 있습니다. 옮길지는 사람이
    // 정합니다 -- 등록 폼이 같은 판단을 이미 했습니다.
    expect(onRevise).toHaveBeenCalledWith(expect.objectContaining({ lat: HERE.lat, lng: HERE.lng }));
  });

  it('찾은 이름을 함께 보여준다', async () => {
    await open(finder({ name: 'Dishoom Kensington', address: '어딘가', location: THERE }));

    await research();

    // 주소만 보여주면 구글이 엉뚱한 지점을 골랐을 때 알아볼 수 없습니다.
    expect(screen.getByText('Dishoom Kensington')).toBeInTheDocument();
  });

  it('옮기기로 하면 그 자리를 보낸다', async () => {
    const { onRevise } = await open(finder());

    await research();
    await userEvent.click(screen.getByRole('button', { name: '이 자리로 핀 옮기기' }));
    await userEvent.click(screen.getByRole('button', { name: '저장' }));

    expect(onRevise).toHaveBeenCalledWith(
      expect.objectContaining({ lat: THERE.lat, lng: THERE.lng }),
    );
  });

  it('아직 저장 전이라고 말한다', async () => {
    await open(finder());

    await research();
    await userEvent.click(screen.getByRole('button', { name: '이 자리로 핀 옮기기' }));

    // 옮겨졌다고 읽고 그만두기를 누르면, 고친 줄 알았던 것이 조용히
    // 사라집니다.
    expect(screen.getByText(/저장하면 핀이 여기로 옮겨져요/)).toBeInTheDocument();
  });

  it('옮기기로 한 뒤에는 옛 핀 자리를 지운다', async () => {
    setup({
      onRevise: vi.fn(async () => ({ ok: true })),
      findPlace: finder(),
      geocodedAddress: 'Belvedere Rd, London SE1 7GQ, UK',
    });
    await userEvent.click(screen.getByRole('button', { name: '고치기' }));

    await research();
    await userEvent.click(screen.getByRole('button', { name: '이 자리로 핀 옮기기' }));

    // 그 값은 옛 핀의 주소입니다. 새 자리 옆에 나란히 두면 무엇과
    // 무엇을 비교하는 줄인지가 뒤집힙니다.
    expect(screen.queryByText(/Belvedere Rd/)).not.toBeInTheDocument();
  });

  it('런던 밖으로 옮기려 하면 저장에서 막는다', async () => {
    const { onRevise } = await open(
      finder({ name: 'Dishoom Manchester', address: '맨체스터', location: { lat: 53.4808, lng: -2.2426 } }),
    );

    await research();
    await userEvent.click(screen.getByRole('button', { name: '이 자리로 핀 옮기기' }));
    await userEvent.click(screen.getByRole('button', { name: '저장' }));

    // 구글이 찾아준 자리라고 늘 런던 안은 아닙니다.
    expect(onRevise).not.toHaveBeenCalled();
    expect(screen.getByText(/런던에서/)).toBeInTheDocument();
  });

  it('못 찾으면 그렇게 말하고 핀은 그대로 둔다', async () => {
    const findPlace = vi.fn(async () => ({
      ok: false as const,
      message: '못 찾았어요. 지도를 움직여 직접 놓아주세요.',
    }));
    setup({ onRevise: vi.fn(async () => ({ ok: true })), findPlace });
    await userEvent.click(screen.getByRole('button', { name: '고치기' }));

    await research();

    expect(await screen.findByRole('alert')).toHaveTextContent('못 찾았어요');
    expect(screen.queryByRole('button', { name: '이 자리로 핀 옮기기' })).not.toBeInTheDocument();
  });

  it('다음 제출로 넘어가면 옮기려던 것도 버린다', async () => {
    const onRevise = vi.fn(async () => ({ ok: true }));
    const { rerender } = setup({ onRevise, findPlace: finder() });
    await userEvent.click(screen.getByRole('button', { name: '고치기' }));
    await research();
    await userEvent.click(screen.getByRole('button', { name: '이 자리로 핀 옮기기' }));

    rerender({ place: { ...pending, id: 'other', name: 'Toconoco' } });
    await userEvent.click(screen.getByRole('button', { name: '고치기' }));

    // 앞 제출에서 옮기려던 자리가 남으면 남의 장소가 그리로 갑니다.
    expect(screen.queryByText(/저장하면 핀이 여기로 옮겨져요/)).not.toBeInTheDocument();
  });
});

describe('ReviewCard 오류 지우기', () => {
  it('칸을 다시 적으면 그 칸의 오류가 사라진다', async () => {
    setup({ onRevise: vi.fn(async () => ({ ok: true })) });
    await userEvent.click(screen.getByRole('button', { name: '고치기' }));

    await userEvent.clear(screen.getByLabelText('장소 이름'));
    await userEvent.click(screen.getByRole('button', { name: '저장' }));
    expect(screen.getByText('장소 이름이 필요해요.')).toBeInTheDocument();

    await userEvent.type(screen.getByLabelText('장소 이름'), 'Dishoom');

    // 안 지우면 제대로 다시 적은 뒤에도 붉은 채로 남습니다. 다음 저장까지
    // 화면이 계속 틀렸다고 말하는 셈입니다.
    expect(screen.queryByText('장소 이름이 필요해요.')).not.toBeInTheDocument();
    expect(screen.getByLabelText('장소 이름')).not.toHaveAttribute('aria-invalid');
  });

  it('다시 적으면 저장 실패 문구도 사라진다', async () => {
    setup({ onRevise: vi.fn(async () => ({ ok: false, message: '이 건은 이미 처리했어요.' })) });
    await userEvent.click(screen.getByRole('button', { name: '고치기' }));

    await userEvent.click(screen.getByRole('button', { name: '저장' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('이 건은 이미 처리했어요.');

    await userEvent.type(screen.getByLabelText('주소'), '!');

    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});
