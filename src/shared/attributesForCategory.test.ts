import { attributesForCategory } from './attributesForCategory';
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
