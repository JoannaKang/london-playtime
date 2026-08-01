import { INITIAL_ATTRIBUTES, INITIAL_CATEGORIES } from './taxonomy';

describe('카테고리 시드', () => {
  it('slug가 중복되지 않는다', () => {
    const slugs = INITIAL_CATEGORIES.map((category) => category.slug);

    expect(new Set(slugs).size).toBe(slugs.length);
  });

  it('slug는 URL에 그대로 쓸 수 있는 형태다', () => {
    for (const category of INITIAL_CATEGORIES) {
      expect(category.slug).toMatch(/^[a-z][a-z0-9-]*$/);
    }
  });
});

describe('속성 시드', () => {
  it('key가 중복되지 않는다', () => {
    const keys = INITIAL_ATTRIBUTES.map((attribute) => attribute.key);

    expect(new Set(keys).size).toBe(keys.length);
  });

  it('select 계열 속성은 선택지를 반드시 갖는다', () => {
    const selectTypes = ['select', 'multiselect'];

    for (const attribute of INITIAL_ATTRIBUTES) {
      if (selectTypes.includes(attribute.type)) {
        expect(attribute.options?.length, `${attribute.key}에 options가 없습니다`).toBeGreaterThan(0);
      }
    }
  });

  it('select가 아닌 속성은 선택지를 갖지 않는다', () => {
    for (const attribute of INITIAL_ATTRIBUTES) {
      if (attribute.type === 'boolean' || attribute.type === 'text' || attribute.type === 'number') {
        expect(attribute.options, `${attribute.key}에 불필요한 options가 있습니다`).toBeUndefined();
      }
    }
  });

  it('존재하지 않는 카테고리를 참조하지 않는다', () => {
    const knownSlugs = new Set(INITIAL_CATEGORIES.map((category) => category.slug));

    for (const attribute of INITIAL_ATTRIBUTES) {
      for (const slug of attribute.categorySlugs) {
        expect(knownSlugs.has(slug), `${attribute.key}가 알 수 없는 카테고리 ${slug}를 참조합니다`).toBe(true);
      }
    }
  });
});
