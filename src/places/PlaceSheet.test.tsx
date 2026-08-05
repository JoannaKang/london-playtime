import { render, screen } from '@testing-library/react';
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
    setup({ ...museum, attributes: {} });

    expect(screen.queryByRole('term')).not.toBeInTheDocument();
    expect(document.querySelector('.place-sheet__highlight')).toBeNull();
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
