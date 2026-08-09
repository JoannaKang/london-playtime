import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CURRENT_PLACE_SCHEMA_VERSION } from '../shared/place';
import type { PlaceRecord } from '../shared/placeRow';
import { INITIAL_ATTRIBUTES, INITIAL_CATEGORIES } from '../shared/taxonomy';
import { ReviewQueue } from './ReviewQueue';

const place = (id: string, name: string): PlaceRecord => ({
  id,
  schemaVersion: CURRENT_PLACE_SCHEMA_VERSION,
  name,
  address: '171 Union St, London SE1 0LN, UK',
  location: { lat: 51.50366, lng: -0.0993 },
  categorySlug: 'cafe',
  summary: '스페셜티커피 종류가 다양하고 테이블 간격이 넓어서 유모차 진입이 쉬워요.',
  attributes: {},
  tags: [],
  photos: [],
  status: 'pending',
  createdAt: '2026-08-04T07:00:00.000Z',
  updatedAt: '2026-08-04T07:00:00.000Z',
});

const first = place('a', 'Scenery');
const second = place('b', 'Towpath Café');

const setup = (
  places = [first, second],
  onDecide = vi.fn(async () => ({ ok: true })),
  onRevise = vi.fn(async () => ({ ok: true })),
) => {
  const onRefresh = vi.fn();

  const queue = (given: PlaceRecord[]) => (
    <ReviewQueue
      places={given}
      categories={INITIAL_CATEGORIES}
      attributes={INITIAL_ATTRIBUTES}
      onDecide={onDecide}
      onRevise={onRevise}
      onRefresh={onRefresh}
    />
  );

  const view = render(queue(places));
  /** 부모가 목록을 다시 받아온 상황을 흉내냅니다. */
  const refreshedTo = (given: PlaceRecord[]) => view.rerender(queue(given));

  return { onDecide, onRevise, onRefresh, refreshedTo };
};

const shownName = () => screen.getByRole('heading', { level: 2 }).textContent;
const click = (name: string | RegExp) => userEvent.click(screen.getByRole('button', { name }));

describe('ReviewQueue', () => {
  it('한 번에 한 장만 보여준다', () => {
    setup();

    expect(shownName()).toBe('Scenery');
    expect(screen.queryByText('Towpath Café')).not.toBeInTheDocument();
  });

  it('몇 건 남았는지 알려준다', () => {
    setup();

    expect(screen.getByText('2건 남음')).toBeInTheDocument();
  });

  it('승인하면 내가 본 상태를 함께 보낸다', async () => {
    const { onDecide, onRefresh } = setup();

    await click('승인');

    expect(onDecide).toHaveBeenCalledWith({ id: 'a', from: 'pending', decision: 'approve' });
    expect(onRefresh).toHaveBeenCalled();
  });

  it('거절하면 사유를 함께 보낸다', async () => {
    const { onDecide } = setup();

    await click('거절');
    await click('이미 있는 곳');

    expect(onDecide).toHaveBeenCalledWith({
      id: 'a',
      from: 'pending',
      decision: 'reject',
      reason: 'duplicate',
    });
  });

  it('나중에는 서버를 부르지 않고 뒤로 보낸다', async () => {
    const { onDecide } = setup();

    await click('나중에');

    // 판단이 안 서는 건에 아무것도 기록하지 않는 것이 요점입니다.
    expect(onDecide).not.toHaveBeenCalled();
    expect(shownName()).toBe('Towpath Café');
  });

  it('미뤄둔 것도 결국 다시 나온다', async () => {
    setup([first]);

    await click('나중에');

    // 한 장뿐이면 미뤄도 그 한 장이 다시 옵니다. 빈 화면이 되면 처리한
    // 것으로 착각합니다.
    expect(shownName()).toBe('Scenery');
  });

  it('보내지 못하면 카드를 넘기지 않는다', async () => {
    setup([first, second], vi.fn(async () => ({ ok: false, message: '보내지 못했어요.' })));

    await click('승인');

    // 넘어가면 그 건이 처리된 것처럼 보입니다.
    expect(await screen.findByRole('alert')).toHaveTextContent('보내지 못했어요.');
    expect(shownName()).toBe('Scenery');
  });

  it('판정한 뒤 되돌릴 수 있다고 알려준다', async () => {
    setup();

    await click('승인');

    // 확인 대화상자를 안 쓰기로 한 대신 두는 안전망입니다.
    expect(await screen.findByText('승인했어요')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '되돌리기' })).toBeInTheDocument();
  });

  it('되돌리면 방금 만든 상태를 조건으로 보낸다', async () => {
    const { onDecide } = setup();

    await click('승인');
    await click('되돌리기');

    // 서버는 지금 상태가 이것과 같을 때만 바꿉니다.
    expect(onDecide).toHaveBeenLastCalledWith({ id: 'a', from: 'approved', decision: 'undo' });
  });

  it('거절을 되돌릴 때도 맞는 상태를 보낸다', async () => {
    const { onDecide } = setup();

    await click('거절');
    await click('광고·스팸');
    await click('되돌리기');

    expect(onDecide).toHaveBeenLastCalledWith({ id: 'a', from: 'rejected', decision: 'undo' });
  });

  it('되돌리기 띠는 스스로 사라지지 않는다', async () => {
    setup();

    await click('승인');

    // 시간이 지나 사라지면 폰에서 읽기도 전에 없어지고, "몇 초 안에
    // 눌러야 한다"는 압박이 판정을 서두르게 합니다.
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(screen.getByRole('button', { name: '되돌리기' })).toBeInTheDocument();
  });

  it('되돌리기 띠를 직접 닫을 수 있다', async () => {
    setup();

    await click('승인');
    await click('알림 닫기');

    expect(screen.queryByRole('button', { name: '되돌리기' })).not.toBeInTheDocument();
  });

  it('볼 게 없으면 그것이 정상이라고 말한다', () => {
    setup([]);

    // 오류처럼 보이면 안 됩니다. 대부분의 날은 이게 정상입니다.
    expect(screen.getByText('지금 볼 게 없어요.')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('마지막 한 장을 처리해 줄이 비어도 되돌릴 수 있다', async () => {
    const { onDecide, refreshedTo } = setup([first]);

    await click('승인');
    // 부모가 새 목록을 받아왔습니다. 방금 승인한 건은 빠져 있습니다.
    refreshedTo([]);

    // 줄이 비어도 직전 한 건은 되돌아갈 수 있어야 합니다.
    expect(screen.getByText('지금 볼 게 없어요.')).toBeInTheDocument();
    await click('되돌리기');
    expect(onDecide).toHaveBeenLastCalledWith({ id: 'a', from: 'approved', decision: 'undo' });
  });
});

describe('ReviewQueue 고치기', () => {
  const open = async () => {
    const rest = setup();
    await userEvent.click(screen.getByRole('button', { name: '고치기' }));
    return rest;
  };

  it('카드가 모르는 것을 채워서 보낸다', async () => {
    const { onRevise } = await open();

    await userEvent.clear(screen.getByLabelText('장소 이름'));
    await userEvent.type(screen.getByLabelText('장소 이름'), 'Scenery Cafe');
    await userEvent.click(screen.getByRole('button', { name: '저장' }));

    /*
     * 좌표를 늘 함께 보냅니다. 이 화면에서는 아직 핀을 못 옮기지만,
     * 화면이 안 보낸 값을 서버가 "안 바뀌었다"로 짐작하기 시작하면
     * 나중에 핀 옮기기를 붙일 때 그 짐작이 어디에 걸려 있는지 알 수
     * 없습니다.
     */
    expect(onRevise).toHaveBeenCalledWith({
      id: 'a',
      name: 'Scenery Cafe',
      address: first.address,
      summary: first.summary,
      lat: first.location.lat,
      lng: first.location.lng,
    });
  });

  it('고치고 나면 목록을 다시 받아온다', async () => {
    const { onRefresh } = await open();
    await userEvent.click(screen.getByRole('button', { name: '저장' }));

    // 고친 값이 카드에 다시 그려져야 무엇이 저장됐는지 눈으로 봅니다.
    await waitFor(() => expect(onRefresh).toHaveBeenCalled());
  });

  it('고치기에 실패해도 이 줄에는 아무것도 안 쓴다', async () => {
    const onRevise = vi.fn(async () => ({ ok: false, message: '이 건은 이미 처리했어요.' }));
    setup([first, second], vi.fn(async () => ({ ok: true })), onRevise);

    await userEvent.click(screen.getByRole('button', { name: '고치기' }));
    await userEvent.click(screen.getByRole('button', { name: '저장' }));

    // 같은 말이 두 곳에 뜨면 어느 쪽이 방금 일어난 일인지 흐려집니다.
    // 이유는 고치던 칸 옆, 카드 안에만 뜹니다.
    const alerts = await screen.findAllByRole('alert');
    expect(alerts).toHaveLength(1);
    expect(alerts[0]).toHaveTextContent('이 건은 이미 처리했어요.');
  });

  it('고친 뒤에도 판정은 따로 남는다', async () => {
    const { onDecide } = await open();
    await userEvent.click(screen.getByRole('button', { name: '저장' }));

    // 고쳤다고 승인되지 않습니다. 다시 이 카드로 돌아와 판정합니다.
    expect(onDecide).not.toHaveBeenCalled();
    expect(await screen.findByRole('button', { name: '승인' })).toBeInTheDocument();
  });
});
