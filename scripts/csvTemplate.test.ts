import { INITIAL_ATTRIBUTES, INITIAL_CATEGORIES, type AttributeDefinition } from '../src/shared/taxonomy';
import { buildColumnGuide, buildHeader, CORE_COLUMNS } from './csvTemplate';

const define = (overrides: Partial<AttributeDefinition> & { key: string }): AttributeDefinition => ({
  label: overrides.key,
  type: 'boolean',
  categorySlugs: [],
  order: 1,
  isActive: true,
  showInFilter: true,
  ...overrides,
});

describe('buildHeader', () => {
  it('기본 열을 먼저 두고 속성 열을 붙인다', () => {
    const header = buildHeader([define({ key: 'highChair' })]);

    expect(header.slice(0, CORE_COLUMNS.length)).toEqual([...CORE_COLUMNS]);
    expect(header.at(-1)).toBe('highChair');
  });

  it('속성을 order 순으로 놓는다', () => {
    const header = buildHeader([define({ key: 'second', order: 2 }), define({ key: 'first', order: 1 })]);

    expect(header.slice(-2)).toEqual(['first', 'second']);
  });

  it('내려둔 속성은 열에 넣지 않는다', () => {
    const header = buildHeader([define({ key: 'retired', isActive: false })]);

    expect(header).not.toContain('retired');
  });

  it('현재 정의의 속성을 모두 담는다', () => {
    // 속성을 추가했는데 시트만 옛날 그대로 남는 상황을 막습니다.
    const header = buildHeader(INITIAL_ATTRIBUTES);

    for (const attribute of INITIAL_ATTRIBUTES) {
      expect(header, `${attribute.key} 열이 빠졌습니다`).toContain(attribute.key);
    }
  });
});

describe('buildColumnGuide', () => {
  const guide = buildColumnGuide(INITIAL_CATEGORIES, INITIAL_ATTRIBUTES);

  it('쓸 수 있는 카테고리를 한국어로 알려준다', () => {
    for (const category of INITIAL_CATEGORIES) {
      expect(guide).toContain(category.label);
    }
  });

  it('선택지가 있는 속성은 쓸 수 있는 값을 나열한다', () => {
    expect(guide).toContain('매장 안까지 가능');
    expect(guide).toContain('엘리베이터 있음');
  });

  it('예/아니오 속성은 무엇을 쓸지 알려준다', () => {
    expect(guide).toContain('Y 또는 N');
  });

  it('카테고리 전용 속성은 어디에 쓰는지 알려준다', () => {
    const liftRow = guide.split('\n').find((line) => line.includes('| liftAccess |'));

    expect(liftRow).toContain('뮤지엄·갤러리');
    expect(liftRow).not.toContain('카페');
  });

  it('전체 공통 속성은 전체로 표시한다', () => {
    const changingTableRow = guide.split('\n').find((line) => line.includes('| changingTable |'));

    expect(changingTableRow).toContain('전체');
  });

  it('빈 칸을 어떻게 다루는지 알려준다', () => {
    // 모르는 정보를 억지로 채우면 틀린 데이터가 쌓입니다.
    expect(guide).toContain('비워두세요');
  });
});
