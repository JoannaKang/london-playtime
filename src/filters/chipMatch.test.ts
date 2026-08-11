import { chipCount, filterByChips, matchesChip } from './chipMatch';
import { filterChipsForCategories, type FilterChip } from './filterChips';
import { INITIAL_ATTRIBUTES } from '../shared/taxonomy';
import type { AttributeValue } from '../shared/attributeValue';
import type { Place } from '../shared/place';

const chipsOf = (slug: string) => filterChipsForCategories(INITIAL_ATTRIBUTES, [slug]);
const chipNamed = (slug: string, label: string) =>
  chipsOf(slug).find((chip) => chip.label === label) as FilterChip;

const aircon = chipNamed('cafe', '에어컨');
const groupTable = chipNamed('cafe', '단체모임 가능');
const sand = chipNamed('park', '모래놀이');

function place(id: string, attributes: Record<string, AttributeValue>): Place {
  return {
    id,
    schemaVersion: 1,
    name: id,
    address: 'London',
    location: { lat: 51.5, lng: -0.1 },
    categorySlug: 'cafe',
    summary: '',
    attributes,
    tags: [],
    photos: [],
    status: 'approved',
    createdAt: '2026-08-11T00:00:00.000Z',
    updatedAt: '2026-08-11T00:00:00.000Z',
  };
}

describe('matchesChip', () => {
  it('값이 맞으면 걸린다', () => {
    expect(matchesChip(place('a', { airConditioning: true }), aircon)).toBe(true);
  });

  it('없다고 적힌 곳은 안 걸린다', () => {
    expect(matchesChip(place('a', { airConditioning: false }), aircon)).toBe(false);
  });

  it('아무도 안 적은 곳도 안 걸린다', () => {
    /*
     * 「없음」과 「모름」이 여기서 한 덩어리가 됩니다. 시트는 둘을 구분해서
     * 그리지만(showWhenUnknown) 필터에는 켜고 끄는 자리밖에 없습니다.
     * 그래서 화면이 「확인된 곳만 보여준다」고 말해야 합니다.
     *
     * 짐작으로 있음 쪽에 넣지는 않습니다. 그러면 유모차를 끌고 헛걸음하게
     * 되고, 그건 안 나오는 것보다 나쁩니다.
     */
    expect(matchesChip(place('a', {}), aircon)).toBe(false);
    expect(matchesChip(place('a', { highChair: true }), aircon)).toBe(false);
  });

  it('선택지는 그 값일 때만 걸린다', () => {
    // 「두어 대까지는 괜찮음」은 반쯤 맞는 답인데, 칩에는 반쯤을 담을
    // 자리가 없습니다. 여럿이 만날 곳을 찾는 사람에게 섞어 주면 안 됩니다.
    expect(matchesChip(place('a', { groupTable: 'roomy' }), groupTable)).toBe(true);
    expect(matchesChip(place('a', { groupTable: 'some' }), groupTable)).toBe(false);
    expect(matchesChip(place('a', { groupTable: 'tight' }), groupTable)).toBe(false);
  });

  it('여러 개 고르는 속성은 그중 하나면 걸린다', () => {
    // 지금 이런 칩은 없지만, 값이 배열인 속성에 칩이 붙는 날 === 로는
    // 영영 안 걸립니다. 조용히 아무것도 안 나오는 쪽으로 틀립니다.
    const chip: FilterChip = {
      id: 'ageBands:toddler',
      attributeKey: 'ageBands',
      value: 'toddler',
      label: '1~2세',
    };

    expect(matchesChip(place('a', { ageBands: ['baby', 'toddler'] }), chip)).toBe(true);
    expect(matchesChip(place('a', { ageBands: ['school'] }), chip)).toBe(false);
  });
});

describe('filterByChips', () => {
  const places = [
    place('둘 다', { airConditioning: true, groupTable: 'roomy' }),
    place('에어컨만', { airConditioning: true, groupTable: 'tight' }),
    place('모름', {}),
  ];

  it('칩이 없으면 그대로 둔다', () => {
    expect(filterByChips(places, [])).toBe(places);
  });

  it('켜둔 칩을 모두 만족해야 남는다', () => {
    expect(filterByChips(places, [aircon, groupTable]).map((p) => p.id)).toEqual(['둘 다']);
  });
});

describe('chipCount', () => {
  const places = [
    place('a', { airConditioning: true, groupTable: 'roomy' }),
    place('b', { airConditioning: true, groupTable: 'tight' }),
    place('c', { airConditioning: false, groupTable: 'roomy' }),
    place('d', {}),
  ];

  it('아무것도 안 켰으면 그 칩만으로 센다', () => {
    expect(chipCount(places, aircon, [])).toBe(2);
    expect(chipCount(places, groupTable, [])).toBe(2);
  });

  it('켜져 있는 칩은 지금 남은 수를 보여준다', () => {
    expect(chipCount(places, aircon, [aircon])).toBe(2);
  });

  it('다른 칩이 켜져 있으면 그것까지 걸러서 센다', () => {
    /*
     * 자기 자신은 빼고 셉니다. 포함해서 세면 꺼져 있는 칩이 전부 0으로
     * 보여서 누를 수 있는 것이 하나도 없는 화면이 됩니다.
     */
    expect(chipCount(places, groupTable, [aircon])).toBe(1);
  });

  it('아무도 안 적은 곳은 세지 않는다', () => {
    // 넷 중 하나는 값이 없습니다. 「에어컨 2」는 나머지 둘에 에어컨이
    // 없다는 말이 아니라, 둘만 확인됐다는 말입니다.
    expect(chipCount(places, aircon, [])).toBeLessThan(places.length);
  });

  it('다른 분류의 칩과도 함께 셀 수 있다', () => {
    // 공원 칩을 카페 목록에 대고 세면 0입니다. 교집합 규칙이 있어서 이런
    // 조합이 화면에 뜰 일은 없지만, 함수가 여기서 터지면 안 됩니다.
    expect(chipCount(places, sand, [])).toBe(0);
  });
});
