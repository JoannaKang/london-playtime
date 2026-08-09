import { attributesForCategory, keepUsableAttributes } from './attributesForCategory';
import type { AttributeDefinition } from './taxonomy';

const build = (overrides: Partial<AttributeDefinition> & { key: string }): AttributeDefinition => ({
  label: overrides.key,
  type: 'boolean',
  categorySlugs: [],
  order: 1,
  isActive: true,
  showInFilter: true,
  ...overrides,
});

const definitions: AttributeDefinition[] = [
  build({ key: 'strollerAccess', order: 3 }),
  build({ key: 'highChair', categorySlugs: ['restaurant', 'cafe'], order: 1 }),
  build({ key: 'duration', categorySlugs: ['museum', 'class'], order: 2 }),
  build({ key: 'retired', isActive: false, order: 0 }),
  build({ key: 'internalNote', showInFilter: false, order: 4 }),
];

const keysFor = (categorySlug: string, filterableOnly = false) =>
  attributesForCategory(definitions, categorySlug, { filterableOnly }).map((d) => d.key);

describe('attributesForCategory', () => {
  it('공통 속성과 해당 카테고리 전용 속성을 함께 돌려준다', () => {
    expect(keysFor('restaurant')).toContain('strollerAccess');
    expect(keysFor('restaurant')).toContain('highChair');
  });

  it('다른 카테고리 전용 속성은 빼고 돌려준다', () => {
    expect(keysFor('museum')).not.toContain('highChair');
    expect(keysFor('restaurant')).not.toContain('duration');
  });

  it('카테고리마다 서로 다른 속성 묶음을 구성한다', () => {
    expect(keysFor('restaurant')).toEqual(['highChair', 'strollerAccess', 'internalNote']);
    expect(keysFor('class')).toEqual(['duration', 'strollerAccess', 'internalNote']);
  });

  it('비활성화된 속성은 돌려주지 않는다', () => {
    expect(keysFor('restaurant')).not.toContain('retired');
  });

  it('order 순으로 정렬해 돌려준다', () => {
    const orders = attributesForCategory(definitions, 'museum').map((d) => d.order);

    expect(orders).toEqual([...orders].sort((a, b) => a - b));
  });

  it('filterableOnly면 필터용 속성만 돌려준다', () => {
    expect(keysFor('restaurant', true)).not.toContain('internalNote');
    expect(keysFor('restaurant', true)).toContain('highChair');
  });

  it('원본 배열의 순서를 바꾸지 않는다', () => {
    const before = definitions.map((d) => d.key);
    attributesForCategory(definitions, 'restaurant');

    expect(definitions.map((d) => d.key)).toEqual(before);
  });
});

describe('keepUsableAttributes', () => {
  it('다른 분류의 답을 버린다', () => {
    // 식당에서 「하이체어」를 고르고 뮤지엄으로 바꾼 상황입니다. 화면은
    // 새 분류의 칸만 그리니 그 값은 어디에도 안 보이는데, 검증은 봅니다.
    const kept = keepUsableAttributes(
      { highChair: true, strollerAccess: false },
      definitions,
      'museum',
    );

    expect(kept).toEqual({ strollerAccess: false });
  });

  it('공통 속성은 어느 분류로 바꿔도 남는다', () => {
    // 분류를 바꿨다고 다시 답하게 하면 버리지 않아도 될 것을 버리는 셈입니다.
    for (const slug of ['restaurant', 'museum', 'park']) {
      expect(keepUsableAttributes({ strollerAccess: true }, definitions, slug), slug).toEqual({
        strollerAccess: true,
      });
    }
  });

  it('정의에 없는 키를 버린다', () => {
    // 속성 이름을 바꾸거나 지우고 배포하면, 그 키를 든 초안이 전부
    // 같은 막다른 길이 됩니다. 그쪽 문도 여기서 닫힙니다.
    const kept = keepUsableAttributes({ highChair: true, 지워진속성: 1 }, definitions, 'cafe');

    expect(kept).toEqual({ highChair: true });
  });

  it('내려간 속성의 답도 버린다', () => {
    // validateAttributes가 이미 조용히 버리는 값입니다. 저장될 일이 없는
    // 값을 초안에만 남겨두면 화면에 안 보이는 상태가 자랍니다.
    expect(keepUsableAttributes({ retired: true }, definitions, 'cafe')).toEqual({});
  });

  it('필터에 안 쓰는 속성은 답을 남긴다', () => {
    // showInFilter는 필터 바에 칩을 세울지의 문제입니다. 폼에서는 묻는
    // 칸이라, 그 답까지 버리면 적은 것이 조용히 사라집니다.
    expect(keepUsableAttributes({ internalNote: true }, definitions, 'cafe')).toEqual({
      internalNote: true,
    });
  });

  it('버릴 것이 없으면 받은 객체를 그대로 돌려준다', () => {
    // 새 객체를 만들면 값이 안 바뀌었는데도 이걸 의존성으로 보는 쪽이
    // 계속 다시 돕니다.
    const values = { highChair: true };

    expect(keepUsableAttributes(values, definitions, 'cafe')).toBe(values);
  });
});
