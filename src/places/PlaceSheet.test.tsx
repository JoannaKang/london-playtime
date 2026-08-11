import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import userEvent from '@testing-library/user-event';
import { CURRENT_PLACE_SCHEMA_VERSION, type Place } from '../shared/place';
import {
  INITIAL_ATTRIBUTE_GROUPS,
  INITIAL_ATTRIBUTES,
  INITIAL_CATEGORIES,
} from '../shared/taxonomy';
import { PlaceSheet } from './PlaceSheet';

const museum: Place = {
  id: 'young-va',
  schemaVersion: CURRENT_PLACE_SCHEMA_VERSION,
  name: 'Young V&A',
  address: 'Cambridge Heath Road, London E2 9PA',
  location: { lat: 51.5296, lng: -0.0553 },
  categorySlug: 'museum',
  summary: '아이가 직접 만지고 놀 수 있는 전시가 많아요.',
  attributes: {
    liftAccess: 'lift',
    changingTable: true,
    freeAdmission: true,
    highChair: true,
    durationMinutes: 120,
  },
  tags: [],
  photos: [],
  status: 'approved',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

const museumCategory = INITIAL_CATEGORIES.find((c) => c.slug === 'museum');

const setup = (place: Place = museum) => {
  const onClose = vi.fn();
  render(
    <PlaceSheet
      place={place}
      category={museumCategory}
      attributes={INITIAL_ATTRIBUTES}
      groups={INITIAL_ATTRIBUTE_GROUPS}
      onClose={onClose}
    />,
  );
  return onClose;
};

/** 이름 옆에 놓인 답을 읽습니다. dt 다음이 dd입니다. */
const valueOf = (label: string) =>
  screen
    .getAllByRole('term')
    .find((term) => term.textContent === label)
    ?.nextElementSibling?.textContent;

describe('PlaceSheet', () => {
  it('장소 이름과 추천 이유를 보여준다', () => {
    setup();

    expect(screen.getByRole('heading', { name: 'Young V&A' })).toBeInTheDocument();
    expect(screen.getByText('아이가 직접 만지고 놀 수 있는 전시가 많아요.')).toBeInTheDocument();
  });

  it('카테고리와 주소를 보여준다', () => {
    setup();

    expect(screen.getByText('뮤지엄·갤러리')).toBeInTheDocument();
    expect(screen.getByText('Cambridge Heath Road, London E2 9PA')).toBeInTheDocument();
  });

  it('해당 카테고리의 속성만 보여준다', () => {
    setup();

    expect(valueOf('엘리베이터')).toBe('있음');
    expect(valueOf('기저귀 갈이대')).toBe('있음');
    // 하이체어는 식당·카페 속성이라 뮤지엄에는 값이 있어도 보여주지 않습니다.
    expect(valueOf('하이체어')).toBeUndefined();
  });

  it('속성을 묶어서 제목과 함께 보여준다', () => {
    setup();

    /*
     * 알약 나열에는 무엇을 말하는 목록인지 알려주는 것이 없었습니다.
     *
     * 제목 문구를 여기 적어두지 않습니다. 라벨은 DB에서 오는 값이고
     * 운영 중에 바뀝니다 — 실제로 세 번 바뀌었고 그때마다 이 테스트가
     * 깨졌습니다. 확인할 것은 "그 이름이 떴는가"지 "그 문구인가"가 아닙니다.
     */
    const labelOf = (slug: string) =>
      INITIAL_ATTRIBUTE_GROUPS.find((group) => group.slug === slug)?.label ?? '';

    expect(screen.getByRole('heading', { name: labelOf('access') })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: labelOf('care') })).toBeInTheDocument();
  });

  it('숫자를 사람이 쓰는 말로 보여준다', () => {
    setup();

    // "소요 시간(분) 120"은 저장된 형태지 사람의 말이 아닙니다.
    expect(valueOf('머무는 시간')).toBe('2시간쯤');
    expect(screen.queryByText(/120/)).not.toBeInTheDocument();
  });

  it('확인해서 없다고 기록한 정보도 보여준다', () => {
    setup({ ...museum, attributes: { ...museum.attributes, freeAdmission: false } });

    // 직접 가서 확인한 정보입니다. 아무도 안 가본 곳과 같이 취급하면 안 됩니다.
    expect(valueOf('입장료')).toBe('유료');
  });

  it('추천 이유를 이름 바로 아래, 시설 정보보다 먼저 보여준다', () => {
    setup();

    /*
     * 사람들이 왜 이곳을 추천하는지가 가장 먼저 알아야 할 정보입니다.
     * 시설 목록은 그 다음에 답을 보강할 뿐, 갈지 말지를 대신 정해주지
     * 못합니다. 기저귀 갈이대 유무를 다 안다고 결정이 서지 않습니다.
     *
     * 한때 순서를 뒤집었더니 추천 이유가 첫 화면 밖으로 밀려났습니다.
     */
    const sheet = document.querySelector('.place-sheet') as HTMLElement;
    const prose = sheet.querySelector('.place-sheet__summary') as HTMLElement;
    const facts = sheet.querySelector('.attribute-groups') as HTMLElement;

    expect(prose).not.toBeNull();
    expect(facts).not.toBeNull();
    // DOCUMENT_POSITION_FOLLOWING = 뒤에 온다
    expect(prose.compareDocumentPosition(facts) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('같은 사실을 두 번 그리지 않는다', () => {
    setup();

    /*
     * 예전에는 맨 위에 요약 알약 줄이 있고 아래에 목록이 또 있었습니다.
     * 알약은 목록에서 골라 만든 것이라, 채워진 속성이 셋 이하인 장소에서는
     * 통째로 겹쳤습니다. 대부분의 장소가 그렇습니다.
     */
    // 값이 아니라 항목 이름으로 셉니다. "있음"은 기저귀 갈이대와
    // 하이체어 양쪽에 나올 수 있고 그건 겹침이 아닙니다.
    const shown = screen.getAllByRole('term').map((node) => node.textContent);

    expect(new Set(shown).size).toBe(shown.length);
    expect(document.querySelector('.place-sheet__highlight')).toBeNull();
  });

  it('길찾기는 이름과 주소를 함께 넘긴다', () => {
    setup();

    // 이름만 넘기면 같은 이름의 다른 지점으로 갈 수 있습니다.
    const link = screen.getByRole('link', { name: '길찾기' });
    expect(link).toHaveAttribute('href', expect.stringContaining(encodeURIComponent('Young V&A')));
    expect(link).toHaveAttribute('href', expect.stringContaining(encodeURIComponent('Cambridge Heath Road')));
  });

  it('영업시간은 담지 않고 구글 지도로 넘긴다', () => {
    setup();

    // 우리가 저장해두면 금방 낡습니다. 문 닫힌 곳에 아이를 데려가게 됩니다.
    const link = screen.getByRole('link', { name: '영업시간·리뷰 보기' });
    expect(link).toHaveAttribute('href', expect.stringContaining('google.com/maps/search'));
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
  });

  it('닫기 버튼을 누르면 닫는다', async () => {
    const onClose = setup();

    await userEvent.click(screen.getByRole('button', { name: '닫기' }));

    expect(onClose).toHaveBeenCalled();
  });

  it('Esc로도 닫는다', async () => {
    const onClose = setup();

    await userEvent.keyboard('{Escape}');

    expect(onClose).toHaveBeenCalled();
  });

  it('카테고리 정의가 내려갔어도 장소를 보여준다', () => {
    const onClose = vi.fn();
    render(<PlaceSheet place={museum} attributes={INITIAL_ATTRIBUTES} onClose={onClose} />);

    // 운영자가 분류를 손봤다는 이유로 장소가 안 보이면 안 됩니다.
    expect(screen.getByRole('heading', { name: 'Young V&A' })).toBeInTheDocument();
    expect(screen.getByText('museum')).toBeInTheDocument();
  });

  it('채워진 정보가 없으면 시설 정보를 아예 그리지 않는다', () => {
    // 카페에는 모른다는 사실 자체가 신호인 속성이 하나도 없습니다.
    setup({ ...museum, categorySlug: 'cafe', attributes: {} });

    expect(screen.queryByRole('term')).not.toBeInTheDocument();
    expect(document.querySelector('.place-sheet__highlight')).toBeNull();
  });

  it('모른다는 것 자체가 신호인 항목은 비어 있어도 남는다', () => {
    /*
     * 뮤지엄의 엘리베이터가 그렇습니다. 유모차를 끄는 사람에게 "없다"와
     * "아무도 안 봤다"는 둘 다 나쁜 소식이고, 뒤엣것을 안 보여주면
     * 그 사람은 있다고 여기고 갑니다.
     */
    setup({ ...museum, attributes: {} });

    expect(screen.getByText('엘리베이터')).toBeInTheDocument();
    expect(screen.getByText('아직 몰라요')).toBeInTheDocument();
    // 나머지 안 채운 칸까지 다 뜨지는 않습니다.
    expect(screen.queryByText('하이체어')).not.toBeInTheDocument();
  });

  it('정보 탭을 먼저 보여준다', () => {
    setup();

    // 3초 안에 답할 질문("여기 갈 만한가")의 답이 정보 쪽에 있습니다.
    expect(screen.getByRole('tab', { name: '정보' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText(museum.summary)).toBeInTheDocument();
    expect(screen.queryByText(/아직 방문 후기가 없어요/)).not.toBeInTheDocument();
  });

  it('후기 탭으로 옮기면 시설 정보 대신 후기 자리를 보여준다', async () => {
    setup();

    await userEvent.click(screen.getByRole('tab', { name: '방문 후기' }));

    expect(screen.getByText(/아직 방문 후기가 없어요/)).toBeInTheDocument();
    // 둘이 한 스크롤에 같이 있으면 세로를 놓고 다툽니다. 탭은 가르는 장치입니다.
    expect(screen.queryByText(museum.summary)).not.toBeInTheDocument();
    expect(screen.queryByRole('term')).not.toBeInTheDocument();
  });

  it('빈 후기 자리에서 그 카테고리에서만 말이 되는 예를 든다', async () => {
    setup();

    await userEvent.click(screen.getByRole('tab', { name: '방문 후기' }));

    // 예시는 카테고리 정의가 갖습니다. 화면에 슬러그별 분기를 두면 카테고리
    // 하나 늘 때마다 배포해야 합니다.
    expect(screen.getByText(new RegExp(museumCategory!.reviewHint!))).toBeInTheDocument();
  });

  it('카테고리 정의가 없어도 빈 후기 자리가 말이 된다', async () => {
    const onClose = vi.fn();
    render(<PlaceSheet place={museum} attributes={INITIAL_ATTRIBUTES} onClose={onClose} />);

    await userEvent.click(screen.getByRole('tab', { name: '방문 후기' }));

    // 조각이 없으면 뒷문장만 씁니다. 문장이 짧아질 뿐 뜻은 그대로입니다.
    expect(screen.getByText(/가보기 전에는 알 수가 없어요/)).toBeInTheDocument();
  });

  it('공유할 길이 없으면 그 버튼을 그리지 않는다', () => {
    setup();

    // 다른 자리들과 같은 규칙입니다. 눌러도 아무 일도 안 나는 버튼을
    // 두느니 없는 편이 낫습니다.
    expect(screen.queryByRole('button', { name: '공유' })).not.toBeInTheDocument();
  });

  it('공유할 길이 있으면 링크가 아니라 버튼으로 그린다', async () => {
    /*
     * 옆의 둘은 눌리면 구글맵으로 나가는 링크입니다. 공유는 여기 머물면서
     * OS 시트를 띄우고 돌아오므로, 낭독에서 다르게 읽히는 것이 맞습니다.
     */
    const onShare = vi.fn();
    render(
      <PlaceSheet
        place={museum}
        attributes={INITIAL_ATTRIBUTES}
        onClose={vi.fn()}
        onShare={onShare}
      />,
    );

    await userEvent.click(screen.getByRole('button', { name: '공유' }));

    expect(onShare).toHaveBeenCalledTimes(1);
  });

  it('후기를 쓸 길이 없으면 버튼을 그리지 않는다', async () => {
    setup();

    await userEvent.click(screen.getByRole('tab', { name: '방문 후기' }));

    // 눌러도 아무 일도 안 나는 버튼은 화면을 고장 난 것으로 기억하게 합니다.
    expect(screen.queryByRole('button', { name: '첫 후기 쓰기' })).not.toBeInTheDocument();
  });

  it('후기를 쓸 길이 있으면 그 자리에서 이어준다', async () => {
    const onWriteReview = vi.fn();
    render(
      <PlaceSheet
        place={museum}
        category={museumCategory}
        attributes={INITIAL_ATTRIBUTES}
        onClose={vi.fn()}
        onWriteReview={onWriteReview}
      />,
    );

    await userEvent.click(screen.getByRole('tab', { name: '방문 후기' }));
    await userEvent.click(screen.getByRole('button', { name: '첫 후기 쓰기' }));

    expect(onWriteReview).toHaveBeenCalled();
  });

  it('마지막으로 확인한 때를 시설 정보 아래에 적는다', () => {
    setup({ ...museum, factsCheckedAt: new Date().toISOString() });

    // 언제 적 이야기인지 모르면 "하이체어 있음"이 지난달 것인지 2년 전
    // 것인지 구분이 안 됩니다.
    const line = screen.getByText(/확인$/);
    expect(line).toBeInTheDocument();
    expect(screen.queryByText(/오래됐어요/)).not.toBeInTheDocument();
    // 표시를 늘 켜두면 방금 확인한 장소도 낡아 보입니다.
    expect(line.closest('.place-sheet__checked')).not.toHaveAttribute('data-stale');
  });

  it('반년이 지나면 오래됐다고 글자로도 말한다', () => {
    const old = new Date();
    old.setFullYear(old.getFullYear() - 1);
    setup({ ...museum, factsCheckedAt: old.toISOString() });

    // 색만으로 표시하면 색각 이상과 햇빛 아래에서 통째로 사라집니다.
    expect(screen.getByText(/오래됐어요/)).toBeInTheDocument();
    expect(document.querySelector('.place-sheet__checked')).toHaveAttribute('data-stale');
  });

  it('확인한 때를 모르면 아무 말도 하지 않는다', () => {
    setup();

    /*
     * 값이 없는 것은 "확인한 적 없음"이 아니라 "알 수 없음"입니다.
     * 모르면서 오래됐다고 하면 멀쩡한 정보를 의심하게 만들고, 최근이라고
     * 하면 없는 사실을 지어냅니다.
     */
    expect(screen.queryByText(/확인$/)).not.toBeInTheDocument();
    expect(screen.queryByText(/오래됐어요/)).not.toBeInTheDocument();
  });

  it('정정할 길이 있으면 정보 탭 아래에 조용히 둔다', async () => {
    const onEdit = vi.fn();
    render(
      <PlaceSheet
        place={museum}
        category={museumCategory}
        attributes={INITIAL_ATTRIBUTES}
        onClose={vi.fn()}
        onEdit={onEdit}
      />,
    );

    await userEvent.click(screen.getByRole('button', { name: '정보가 달라졌나요?' }));

    expect(onEdit).toHaveBeenCalled();
  });

  it('정정할 길이 없으면 그 자리를 만들지 않는다', () => {
    setup();

    // 눌러도 아무 일도 안 나는 자리를 두느니 없는 편이 낫습니다.
    expect(screen.queryByRole('button', { name: '정보가 달라졌나요?' })).not.toBeInTheDocument();
  });

  it('정정은 후기 탭에 두지 않는다', async () => {
    render(
      <PlaceSheet
        place={museum}
        category={museumCategory}
        attributes={INITIAL_ATTRIBUTES}
        onClose={vi.fn()}
        onEdit={vi.fn()}
      />,
    );

    await userEvent.click(screen.getByRole('tab', { name: '방문 후기' }));

    /*
     * 시설 정보를 고치는 일은 정보 탭의 것입니다. 후기 탭에도 두면 무엇을
     * 고치는지 -- 시설 정보인지 자기가 쓴 후기인지 -- 헷갈립니다.
     */
    expect(screen.queryByRole('button', { name: '정보가 달라졌나요?' })).not.toBeInTheDocument();
  });

  it('문 닫은 곳을 알릴 길이 있으면 정정 아래에 둔다', async () => {
    const onReportClosed = vi.fn();
    render(
      <PlaceSheet
        place={museum}
        category={museumCategory}
        attributes={INITIAL_ATTRIBUTES}
        onClose={vi.fn()}
        onEdit={vi.fn()}
        onReportClosed={onReportClosed}
      />,
    );

    /*
     * 정정이 먼저입니다. 훨씬 자주 쓰는 길이고, 폐업은 되돌리기 비싼
     * 쪽이라 급히 누르다 먼저 만나면 안 됩니다.
     */
    const links = screen.getAllByRole('button', { name: /달라졌나요|닫았나요/ });
    expect(links.map((link) => link.textContent)).toEqual([
      '정보가 달라졌나요?',
      '문을 닫았나요?',
    ]);

    await userEvent.click(screen.getByRole('button', { name: '문을 닫았나요?' }));
    expect(onReportClosed).toHaveBeenCalled();
  });

  it('알릴 길이 없으면 그 자리를 만들지 않는다', () => {
    setup();

    expect(screen.queryByRole('button', { name: '문을 닫았나요?' })).not.toBeInTheDocument();
  });

  it('방향키로 탭을 옮길 수 있다', async () => {
    setup();

    screen.getByRole('tab', { name: '정보' }).focus();
    await userEvent.keyboard('{ArrowRight}');

    // role="tab"을 선언해놓고 방향키가 안 먹으면 선언과 동작이 어긋납니다.
    expect(screen.getByRole('tab', { name: '방문 후기' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tab', { name: '방문 후기' })).toHaveFocus();
  });

  it('다른 핀을 누르면 정보 탭부터 다시 본다', async () => {
    const park: Place = { ...museum, id: 'london-fields', name: 'London Fields' };
    const { rerender } = render(
      <PlaceSheet
        place={museum}
        category={museumCategory}
        attributes={INITIAL_ATTRIBUTES}
        onClose={vi.fn()}
      />,
    );

    await userEvent.click(screen.getByRole('tab', { name: '방문 후기' }));
    rerender(
      <PlaceSheet
        place={park}
        category={museumCategory}
        attributes={INITIAL_ATTRIBUTES}
        onClose={vi.fn()}
      />,
    );

    // 후기 탭인 채로 장소만 바뀌면, 방금 누른 곳이 어떤 곳인지 모르는 채로
    // 남의 후기부터 읽게 됩니다.
    expect(screen.getByRole('tab', { name: '정보' })).toHaveAttribute('aria-selected', 'true');
  });

  it('탭을 바꾸면 바뀐 높이를 다시 알려준다', async () => {
    const onHeightChange = vi.fn();
    render(
      <PlaceSheet
        place={museum}
        category={museumCategory}
        attributes={INITIAL_ATTRIBUTES}
        onClose={vi.fn()}
        onHeightChange={onHeightChange}
      />,
    );
    onHeightChange.mockClear();

    await userEvent.click(screen.getByRole('tab', { name: '방문 후기' }));

    // 지도는 이 높이만큼을 가려진 것으로 보고 핀 자리를 잡습니다. 다시 재지
    // 않으면 방금 누른 핀이 시트 뒤에 숨습니다.
    expect(onHeightChange).toHaveBeenCalled();
  });

  it('그 장소의 후기를 가져와 보여준다', async () => {
    const loadReviews = vi.fn(async (placeId: string) => [
      {
        id: 'r1',
        placeId,
        body: '물놀이터는 6월 첫 주부터 열었어요.',
        photos: [],
        status: 'approved' as const,
        createdAt: '2026-06-18T09:00:00.000Z',
      },
    ]);
    render(
      <PlaceSheet
        place={museum}
        category={museumCategory}
        attributes={INITIAL_ATTRIBUTES}
        onClose={vi.fn()}
        loadReviews={loadReviews}
      />,
    );

    await userEvent.click(screen.getByRole('tab', { name: /방문 후기/ }));

    expect(await screen.findByText('물놀이터는 6월 첫 주부터 열었어요.')).toBeInTheDocument();
    expect(loadReviews).toHaveBeenCalledWith(museum.id);
  });

  /*
   * 손가락 하나를 흉내 냅니다.
   *
   * fireEvent.pointerDown을 그대로 쓸 수 없습니다. jsdom에는 PointerEvent가
   * 없어서 좌표와 isPrimary가 통째로 빠지고, 그러면 어느 방향으로 얼마나
   * 끌었는지가 늘 undefined가 되어 시험 자체가 성립하지 않습니다.
   */
  const dragSheet = (from: number, to: number) => {
    const sheet = document.querySelector('.place-sheet') as HTMLElement;
    const send = (type: string, y: number) => {
      const event = new Event(type, { bubbles: true });
      Object.assign(event, { isPrimary: true, pointerId: 1, clientX: 100, clientY: y });
      fireEvent(sheet, event);
    };
    send('pointerdown', from);
    send('pointermove', to);
    send('pointerup', to);
  };

  it('아래로 끌어내리면 닫는다', () => {
    const onClose = setup();

    dragSheet(100, 320);

    /*
     * 닫는 길이 X 버튼 하나뿐이면 그 버튼을 못 찾은 사람에게는 닫는 길이
     * 없는 것과 같습니다. 아래로 미는 것은 배워서 아는 손짓이 아닙니다.
     */
    expect(onClose).toHaveBeenCalled();
  });

  it('카드 아래쪽 버튼 줄에서 끌어도 닫힌다', () => {
    const onClose = setup();
    const actions = document.querySelector('.place-sheet__actions') as HTMLElement;
    const send = (type: string, y: number) => {
      const event = new Event(type, { bubbles: true });
      Object.assign(event, { isPrimary: true, pointerId: 1, clientX: 100, clientY: y });
      fireEvent(actions, event);
    };

    send('pointerdown', 100);
    send('pointermove', 320);
    send('pointerup', 320);

    /*
     * 손잡이와 제목 줄만 허용했더니 카드 위쪽은 끌리고 아래쪽은 안 끌렸습니다.
     * 사용자가 보기에 같은 카드인데 위와 아래가 다르게 동작하는 것은
     * 규칙이 아니라 고장입니다.
     */
    expect(onClose).toHaveBeenCalled();
  });

  it('위로 끌면 닫지 않는다', () => {
    const onClose = setup();

    dragSheet(320, 100);

    // 시트는 이미 제 높이만큼 차 있습니다. 위로 끌 자리가 없습니다.
    expect(onClose).not.toHaveBeenCalled();
  });

  it('열릴 때 포커스가 화면을 밀지 않는다', () => {
    const focus = vi.spyOn(HTMLElement.prototype, 'focus');
    setup();

    /*
     * 이 포커스는 시트가 아직 화면 아래로 100% 내려가 있을 때 일어납니다.
     * preventScroll이 없으면 브라우저가 "포커스 받은 것이 화면 밖에 있네"
     * 하고 조상 상자를 스크롤해서 끌어옵니다. 그러면 지도까지 통째로 위로
     * 밀려서, 시트가 올라오는 것이 아니라 화면 전체를 덮었다가 제자리로
     * 돌아가는 것처럼 보입니다.
     */
    expect(focus).toHaveBeenCalledWith({ preventScroll: true });
    focus.mockRestore();
  });

  it('아래에서 올라온다', async () => {
    setup();
    const sheet = document.querySelector('.place-sheet') as HTMLElement;

    /*
     * 첫 프레임에는 화면 아래에 있습니다. 이 자리가 없으면 전이가 출발할
     * 곳이 없어서 시트가 통째로 나타나고, 그러면 아래에서 온 것이 아니라
     * 지도를 한 번에 덮은 것으로 보입니다.
     */
    expect(sheet).toHaveClass('place-sheet--entering');

    // 다음 프레임에 놓아주면 그때부터 미끄러져 올라옵니다.
    await waitFor(() => expect(sheet).not.toHaveClass('place-sheet--entering'));
  });

  it('후기 탭을 누르기 전에 미리 가져온다', async () => {
    const loadReviews = vi.fn(async () => []);
    render(
      <PlaceSheet
        place={museum}
        category={museumCategory}
        attributes={INITIAL_ATTRIBUTES}
        onClose={vi.fn()}
        loadReviews={loadReviews}
      />,
    );

    /*
     * 아직 아무 탭도 안 눌렀습니다. 누른 뒤에 받으면 그 왕복 동안 패널이
     * 비고, 그 빈 흰 면이 탭을 넘길 때의 깜빡임입니다. 화면 녹화에서
     * 네 프레임(약 67ms)으로 확인했습니다.
     *
     * 사람은 시트를 열고 추천 이유부터 읽으므로, 그 사이에 받아두면
     * 누르는 순간에는 이미 손에 있습니다.
     */
    await waitFor(() => expect(loadReviews).toHaveBeenCalledWith(museum.id));
    expect(screen.getByRole('tab', { name: '정보' })).toHaveAttribute('aria-selected', 'true');
  });

  it('탭을 오가도 후기를 다시 가져오지 않는다', async () => {
    const loadReviews = vi.fn(async () => []);
    render(
      <PlaceSheet
        place={museum}
        category={museumCategory}
        attributes={INITIAL_ATTRIBUTES}
        onClose={vi.fn()}
        loadReviews={loadReviews}
      />,
    );
    await waitFor(() => expect(loadReviews).toHaveBeenCalledTimes(1));

    await userEvent.click(screen.getByRole('tab', { name: /방문 후기/ }));
    await userEvent.click(screen.getByRole('tab', { name: '정보' }));
    await userEvent.click(screen.getByRole('tab', { name: /방문 후기/ }));

    // 탭은 보는 자리를 바꾸는 것이지 새로 묻는 일이 아닙니다.
    expect(loadReviews).toHaveBeenCalledTimes(1);
  });

  it('다른 핀을 누르면 그 장소의 후기를 다시 가져온다', async () => {
    const park: Place = { ...museum, id: 'london-fields', name: 'London Fields' };
    const loadReviews = vi.fn(async () => []);
    const props = { attributes: INITIAL_ATTRIBUTES, onClose: vi.fn(), loadReviews };
    const { rerender } = render(<PlaceSheet place={museum} {...props} />);

    await userEvent.click(screen.getByRole('tab', { name: /방문 후기/ }));
    expect(loadReviews).toHaveBeenLastCalledWith('young-va');

    rerender(<PlaceSheet place={park} {...props} />);
    await userEvent.click(screen.getByRole('tab', { name: /방문 후기/ }));

    // 시트는 언마운트되지 않습니다. 다시 부르지 않으면 앞 장소의 후기가
    // 다른 장소의 이름 아래 그대로 남습니다.
    expect(loadReviews).toHaveBeenLastCalledWith('london-fields');
  });

  it('왼쪽으로 밀면 후기 탭으로 넘어간다', () => {
    setup();
    const panel = screen.getByRole('tabpanel');

    fireEvent.touchStart(panel, { touches: [{ clientX: 300, clientY: 400 }] });
    fireEvent.touchMove(panel, { touches: [{ clientX: 200, clientY: 402 }] });
    fireEvent.touchEnd(panel);

    expect(screen.getByRole('tab', { name: '방문 후기' })).toHaveAttribute('aria-selected', 'true');
  });

  it('끝에서 더 밀어도 되감기지 않는다', () => {
    setup();
    const panel = screen.getByRole('tabpanel');

    // 정보 탭에서 오른쪽으로 밀면 이전 탭이 없습니다. 되감으면 둘뿐인 탭에서
    // "되돌아가기"와 "되감기"가 같은 손짓이 되어 밀 때마다 왔다 갔다 합니다.
    fireEvent.touchStart(panel, { touches: [{ clientX: 100, clientY: 400 }] });
    fireEvent.touchMove(panel, { touches: [{ clientX: 220, clientY: 400 }] });
    fireEvent.touchEnd(panel);

    expect(screen.getByRole('tab', { name: '정보' })).toHaveAttribute('aria-selected', 'true');
  });

  it('세로로 굴리면 탭이 넘어가지 않는다', () => {
    setup();
    const panel = screen.getByRole('tabpanel');

    fireEvent.touchStart(panel, { touches: [{ clientX: 300, clientY: 500 }] });
    fireEvent.touchMove(panel, { touches: [{ clientX: 296, clientY: 440 }] });
    fireEvent.touchMove(panel, { touches: [{ clientX: 180, clientY: 300 }] });
    fireEvent.touchEnd(panel);

    // 시트는 위아래로 굴러가야 합니다. 굴릴 때마다 탭이 넘어가면 못 읽습니다.
    expect(screen.getByRole('tab', { name: '정보' })).toHaveAttribute('aria-selected', 'true');
  });

  /*
   * 아래 둘은 jsdom이 볼 수 없는 규칙이라 파일을 직접 읽습니다.
   *
   * 스타일시트를 붙이지 않으므로 getComputedStyle로는 확인이 안 됩니다.
   * 그렇다고 안 지키면 폰에서만 조용히 깨지고, 폰이 이 서비스의 유일한
   * 화면입니다. categoryGlyphs 테스트가 같은 이유로 같은 수법을 씁니다.
   */
  const css = () => readFileSync('src/places/PlaceSheet.css', 'utf8');

  it('넘기는 동안 세로 스크롤이 브라우저 몫으로 남는다', () => {
    // none으로 막으면 시트가 안 굴러가고, 선언이 없으면 넘길 때마다 흔들립니다.
    expect(css()).toContain('touch-action: pan-y');
  });

  it('움직임을 줄여달라고 하면 그리지 않는다', () => {
    const rules = css();
    expect(rules).toContain('prefers-reduced-motion: reduce');
    // 선언만 해두고 안에서 애니메이션을 안 끄면 아무 일도 안 합니다.
    const guarded = rules.slice(rules.indexOf('prefers-reduced-motion: reduce'));
    expect(guarded).toContain('animation: none');
  });

  it('열리면 시트로 포커스를 옮긴다', () => {
    setup();

    // 이 시트에는 우리 화면 안에만 있는 길이 생깁니다. 뜬 사실을 알리지
    // 않으면 화면 낭독으로는 그 길에 닿을 방법이 없습니다.
    expect(document.querySelector('.place-sheet')).toHaveFocus();
  });

  it('다른 핀을 눌러 장소가 바뀌어도 다시 알린다', () => {
    const park: Place = { ...museum, id: 'london-fields', name: 'London Fields' };
    const { rerender } = render(
      <PlaceSheet place={museum} attributes={INITIAL_ATTRIBUTES} onClose={vi.fn()} />,
    );

    // 포커스를 다른 데로 옮겨두고, 장소만 바꿉니다.
    screen.getByRole('button', { name: '닫기' }).focus();
    rerender(<PlaceSheet place={park} attributes={INITIAL_ATTRIBUTES} onClose={vi.fn()} />);

    // 시트는 언마운트되지 않고 내용만 바뀝니다. 다시 옮기지 않으면 장소가
    // 통째로 달라졌는데 낭독은 아무 말도 하지 않습니다.
    expect(document.querySelector('.place-sheet')).toHaveFocus();
  });

  it('닫으면 원래 있던 자리로 포커스를 돌려놓는다', () => {
    const opener = document.createElement('button');
    document.body.append(opener);
    opener.focus();

    const { unmount } = render(
      <PlaceSheet place={museum} attributes={INITIAL_ATTRIBUTES} onClose={vi.fn()} />,
    );
    unmount();

    // 돌려놓지 않으면 포커스가 body로 떨어져 Tab을 처음부터 다시 돌려야 합니다.
    expect(opener).toHaveFocus();
    opener.remove();
  });

  it('시트 이름을 제목에서 가져와 두 번 읽히지 않게 한다', () => {
    setup();

    const sheet = document.querySelector('.place-sheet');
    // aria-label로 이름을 한 번 더 적으면 h2와 겹쳐 같은 이름이 두 번 들립니다.
    expect(sheet).not.toHaveAttribute('aria-label');
    expect(sheet).toHaveAccessibleName('Young V&A');
    // 모달이 아닙니다. 뒤의 지도를 계속 보라고 만든 형태입니다.
    expect(sheet).not.toHaveAttribute('role', 'dialog');
  });
});

describe('PlaceSheet 링크', () => {
  it('링크가 있으면 카드를 그린다', () => {
    setup({ ...museum, links: [{ url: 'https://www.instagram.com/reel/Abc/', kind: 'video' }] });

    expect(screen.getByRole('link', { name: /영상으로 보기/ })).toHaveAttribute(
      'href',
      'https://www.instagram.com/reel/Abc/',
    );
  });

  it('링크가 없으면 아무것도 그리지 않는다', () => {
    setup();

    // 링크 없는 장소가 대다수입니다. 빈 자리를 두면 대다수 시트가
    // 미완성으로 보입니다.
    expect(screen.queryByText(/영상으로 보기|자세히 보기/)).not.toBeInTheDocument();
  });

  it('링크가 여럿이면 옆으로 밀어 보게 한다', () => {
    const { container } = render(
      <PlaceSheet
        place={{
          ...museum,
          links: [
            { url: 'https://x.com/a', kind: 'page' },
            { url: 'https://x.com/b', kind: 'video' },
          ],
        }}
        category={museumCategory}
        attributes={INITIAL_ATTRIBUTES}
        groups={INITIAL_ATTRIBUTE_GROUPS}
        onClose={vi.fn()}
      />,
    );

    // 세로로 쌓으면 링크 두 개에 700px입니다. 시트가 링크로만 채워지고
    // 아래 시설 목록과 후기는 아무도 못 봅니다.
    expect(container.querySelector('.place-links--many')).toBeInTheDocument();
    // 하단 행동 줄의 "영업시간·리뷰 보기"와 섞이지 않게 카드 문구로 셉니다.
    expect(screen.getAllByRole('link', { name: /자세히 보기|영상으로 보기/ })).toHaveLength(2);
  });

  it('링크가 하나면 폭을 다 쓴다', () => {
    const { container } = render(
      <PlaceSheet
        place={{ ...museum, links: [{ url: 'https://x.com/a', kind: 'page' }] }}
        category={museumCategory}
        attributes={INITIAL_ATTRIBUTES}
        groups={INITIAL_ATTRIBUTE_GROUPS}
        onClose={vi.fn()}
      />,
    );

    // 하나뿐인데 좁혀 놓으면 옆에 뭔가 더 있는 것처럼 보입니다.
    expect(container.querySelector('.place-links--many')).not.toBeInTheDocument();
    expect(container.querySelector('.place-links')).toBeInTheDocument();
  });

  it('그림 없는 링크만 있으면 큰 틀을 그리지 않는다', () => {
    const { container } = render(
      <PlaceSheet
        place={{
          ...museum,
          links: [
            { url: 'https://x.com/a', kind: 'page' },
            { url: 'https://x.com/b', kind: 'video' },
          ],
        }}
        category={museumCategory}
        attributes={INITIAL_ATTRIBUTES}
        groups={INITIAL_ATTRIBUTE_GROUPS}
        onClose={vi.fn()}
      />,
    );

    /*
     * 4:5 틀은 옆 카드와 크기를 맞추려고 있는 것입니다. 아무도 그림이
     * 없으면 맞출 상대가 없는데, 그래도 그리면 아무 말도 하지 않는 자리가
     * 시트에서 가장 큰 면적을 차지합니다.
     */
    expect(container.querySelectorAll('.place-link__frame')).toHaveLength(0);
    expect(container.querySelectorAll('.place-link--bare')).toHaveLength(2);
  });

  it('하나라도 그림이 있으면 전부 틀을 지킨다', () => {
    vi.stubEnv('VITE_SUPABASE_URL', 'https://project.supabase.co');
    vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', 'sb_publishable_값');

    const { container } = render(
      <PlaceSheet
        place={{
          ...museum,
          links: [
            { url: 'https://x.com/a', kind: 'video', thumbPath: '2026-08/a.jpg' },
            { url: 'https://x.com/b', kind: 'page' },
          ],
        }}
        category={museumCategory}
        attributes={INITIAL_ATTRIBUTES}
        groups={INITIAL_ATTRIBUTE_GROUPS}
        onClose={vi.fn()}
      />,
    );

    // 크기가 다르면 짧은 카드에 빈 자리가 크게 생기고 줄 전체가 어긋나
    // 보입니다. 그림 없는 쪽도 함께 틀을 잡습니다.
    expect(container.querySelectorAll('.place-link__frame')).toHaveLength(2);
    expect(container.querySelectorAll('.place-link--bare')).toHaveLength(0);

    vi.unstubAllEnvs();
  });

  it('추천 이유 바로 다음에 온다', () => {
    setup({ ...museum, links: [{ url: 'https://x.com/a', kind: 'page' }] });

    // "왜 좋았나요"를 읽은 직후가 그 영상을 보고 싶어지는 자리입니다.
    // 시설 목록 뒤로 밀면 이미 갈지 말지 정한 뒤라 늦습니다.
    const summary = screen.getByText(museum.summary);
    const card = screen.getByRole('link', { name: /자세히 보기/ });

    expect(summary.compareDocumentPosition(card) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});
