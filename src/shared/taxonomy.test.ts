import { attributesForCategory } from './attributesForCategory';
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

describe('카테고리별 속성 구성', () => {
  const keysFor = (categorySlug: string) =>
    attributesForCategory(INITIAL_ATTRIBUTES, categorySlug).map((attribute) => attribute.key);

  it('식당에는 하이체어·아이 메뉴를 묻고 소요 시간은 묻지 않는다', () => {
    expect(keysFor('restaurant')).toEqual(expect.arrayContaining(['highChair', 'kidsMenu']));
    expect(keysFor('restaurant')).not.toContain('durationMinutes');
  });

  it('뮤지엄·클래스에는 소요 시간을 묻고 하이체어는 묻지 않는다', () => {
    for (const slug of ['museum', 'class']) {
      expect(keysFor(slug)).toContain('durationMinutes');
      expect(keysFor(slug)).not.toContain('highChair');
      expect(keysFor(slug)).not.toContain('kidsMenu');
    }
  });

  it('공통 속성은 모든 카테고리에 나타난다', () => {
    for (const category of INITIAL_CATEGORIES) {
      expect(keysFor(category.slug)).toEqual(
        expect.arrayContaining(['changingTable', 'ageBands', 'nursingRoom']),
      );
    }
  });

  it('식당·카페에는 유모차 반입을, 뮤지엄·클래스에는 엘리베이터를 묻는다', () => {
    // 같은 "유모차 접근성"이라도 카페에서는 좁아서 못 들어가는 게 문제고,
    // 뮤지엄에서는 위층까지 올라갈 수 있느냐가 문제입니다.
    for (const slug of ['restaurant', 'cafe']) {
      expect(keysFor(slug)).toContain('strollerIndoor');
      expect(keysFor(slug)).not.toContain('liftAccess');
    }

    for (const slug of ['museum', 'class']) {
      expect(keysFor(slug)).toContain('liftAccess');
      expect(keysFor(slug)).not.toContain('strollerIndoor');
    }
  });

  it('유모차 관련 속성을 각 카테고리에서 가장 먼저 묻는다', () => {
    // 부모가 갈지 말지 정하는 가장 결정적인 정보라 맨 앞에 옵니다.
    // 상세 화면 배지도 이 순서를 따르므로 순서가 곧 중요도입니다.
    for (const category of INITIAL_CATEGORIES) {
      expect(keysFor(category.slug)[0]).toMatch(/^(strollerIndoor|liftAccess)$/);
    }
  });

  it('수유 공간은 세부정보로만 두고 필터로 만들지 않는다', () => {
    const nursingRoom = INITIAL_ATTRIBUTES.find((attribute) => attribute.key === 'nursingRoom');

    expect(nursingRoom?.showInFilter).toBe(false);
  });

  it('모든 카테고리가 최소한 하나의 속성을 갖는다', () => {
    for (const category of INITIAL_CATEGORIES) {
      expect(keysFor(category.slug).length, `${category.slug}에 속성이 없습니다`).toBeGreaterThan(0);
    }
  });
});
