import { attributesForCategory } from './attributesForCategory';
import { INITIAL_ATTRIBUTE_GROUPS, INITIAL_ATTRIBUTES, INITIAL_CATEGORIES } from './taxonomy';

describe('카테고리 시드', () => {
  it('slug가 중복되지 않는다', () => {
    const slugs = INITIAL_CATEGORIES.map((category) => category.slug);

    expect(new Set(slugs).size).toBe(slugs.length);
  });

  it('핀을 어디에 맞출지 카테고리마다 알려준다', () => {
    // "정확한 자리"의 뜻이 카테고리마다 다릅니다. 카페는 가게 입구지만
    // 공원은 정문이 아니라 놀이터 자리입니다.
    for (const category of INITIAL_CATEGORIES) {
      expect(category.pinHint, `${category.slug}에 핀 안내가 없습니다`).toBeTruthy();
    }

    const park = INITIAL_CATEGORIES.find((category) => category.slug === 'park');
    expect(park?.pinHint).toContain('놀이터');
  });

  it('등록 폼의 추천 이유 예시를 카테고리마다 갖는다', () => {
    /*
     * 이게 없으면 화면이 카페 예시 한 줄로 내려앉습니다. 공원을 등록하는
     * 사람도 "유모차를 끌고 들어가도 자리를 옮겨주고"를 보게 되는데,
     * 그건 도움이 아니라 이 서비스가 여기를 모른다는 증거입니다.
     */
    for (const category of INITIAL_CATEGORIES.filter((c) => c.isActive)) {
      expect(category.summaryExample, `${category.slug}에 등록 예시가 없습니다`).toBeTruthy();
      // 후기 예시와 달리 "예)"로 시작하지 않습니다. 그 자리에 그대로 놓이는 말입니다.
      expect(category.summaryExample, `${category.slug}의 등록 예시`).not.toMatch(/^예\) /);
    }
  });

  it('후기 안내 문구를 카테고리마다 갖는다', () => {
    // 안내가 화면 코드에 있으면 카테고리 하나 늘 때마다 배포해야 합니다.
    // 정의가 갖고 화면은 읽기만 합니다.
    for (const category of INITIAL_CATEGORIES.filter((c) => c.isActive)) {
      expect(category.reviewHint, `${category.slug}에 후기 안내가 없습니다`).toBeTruthy();
      expect(category.reviewExample, `${category.slug}에 예시 문장이 없습니다`).toBeTruthy();
      expect(category.photoHint, `${category.slug}에 사진 안내가 없습니다`).toBeTruthy();
    }
  });

  it('후기 안내는 그 카테고리에서만 말이 되는 것을 묻는다', () => {
    const hintOf = (slug: string) =>
      INITIAL_CATEGORIES.find((category) => category.slug === slug)?.reviewHint ?? '';

    // 공원에서 키즈 메뉴를 묻거나 카페에서 물놀이터를 물으면, 예시가 도움이
    // 아니라 이 서비스가 여기를 모른다는 증거가 됩니다.
    expect(hintOf('park')).toContain('물놀이터');
    expect(hintOf('park')).not.toContain('메뉴');
    expect(hintOf('cafe')).toContain('메뉴');
    expect(hintOf('cafe')).not.toContain('물놀이터');
    expect(hintOf('library')).toContain('라임타임');
    expect(hintOf('shopping')).toContain('수유실');
  });

  it('후기 안내는 조각이고 예시는 문장이다', () => {
    for (const category of INITIAL_CATEGORIES.filter((c) => c.isActive)) {
      // 뒷문장("…같은 건 가보기 전에는 알 수가 없어요")은 화면이 갖습니다.
      // 조각에 마침표가 붙으면 이어 붙였을 때 문장이 두 번 끝납니다.
      expect(category.reviewHint, `${category.slug}의 안내`).not.toContain('.');
      // 예시는 그대로 입력칸에 놓이므로 완성된 문장이어야 합니다.
      expect(category.reviewExample, `${category.slug}의 예시`).toMatch(/^예\) /);
      expect(category.reviewExample, `${category.slug}의 예시`).toMatch(/[.?]$/);
    }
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

  it('공원에는 시설을 묻고 실내용 속성은 묻지 않는다', () => {
    // 모래는 사철 있고 물놀이는 여름에만 엽니다. 오늘 어디로 갈지 정할 때
    // 더 믿을 만한 쪽이 앞자리를 갖습니다.
    expect(keysFor('park')[0]).toBe('sandPlay');
    expect(keysFor('park')).toEqual(
      expect.arrayContaining(['waterPlay', 'parkToilet', 'picnicTable', 'waterFountain']),
    );

    // 여름에는 물놀이 하나로 그날 어디 갈지가 정해집니다. 모래와 같은
    // 무게라 등록 폼에서 접히지 않습니다.
    const weightOf = (key: string) =>
      INITIAL_ATTRIBUTES.find((attribute) => attribute.key === key)?.importance;
    expect(weightOf('waterPlay')).toBe(weightOf('sandPlay'));

    for (const key of ['highChair', 'kidsMenu', 'strollerIndoor', 'liftAccess']) {
      expect(keysFor('park'), `공원에 ${key}를 묻고 있습니다`).not.toContain(key);
    }
  });

  it('모든 곳에서 답이 같은 질문은 두지 않는다', () => {
    // 런던 놀이터는 사실상 다 울타리가 있습니다. 답이 늘 같은 질문은
    // 고를 때 아무 도움이 안 되고 폼에서 자리만 차지합니다.
    expect(INITIAL_ATTRIBUTES.map((attribute) => attribute.key)).not.toContain('fencedPlayground');
  });

  it('실내놀이터에는 수영장과 소프트플레이를 나란히 먼저 묻는다', () => {
    // 두 select가 붙어 있어야 "이 둘 중 뭐가 있나"가 한 덩어리로 읽힙니다.
    // 사이에 예/아니오 칸이 끼면 형태가 달라져 그 연결이 끊깁니다.
    expect(keysFor('indoorplay').slice(0, 2)).toEqual(['kidsPool', 'softPlay']);
  });

  it('실내놀이터에는 엘리베이터와 예약을 묻지 않는다', () => {
    /*
     * 유모차를 입구에 세우고 들어가는 곳이라 다녀온 사람도 층은 대개
     * 못 봅니다. 예약은 boolean이 위험한 쪽으로 틀립니다 -- 실제 형태는
     * "주말은 사실상 필수, 평일은 그냥 가도 됨"인데, 평일에 다녀온 사람이
     * 「필요 없음」을 고르면 그걸 믿은 사람이 토요일에 만석을 만납니다.
     */
    for (const key of ['liftAccess', 'bookingRequired']) {
      expect(keysFor('indoorplay'), `실내놀이터에 ${key}를 묻고 있습니다`).not.toContain(key);
    }
  });

  it('실내놀이터 요금은 무료냐 유료냐만 묻는다', () => {
    /*
     * 같은 시설이 나이·시간대·요일·자치구 주민 여부로 여러 구간에 걸칩니다.
     * 구간을 고르게 하면 틀린 값이 정의의 권위를 입습니다. 정확한 표는
     * 공식 페이지 링크가, 실제로 낸 돈은 조건이 붙은 산문이 맡습니다.
     */
    expect(keysFor('indoorplay')).toContain('freeAdmission');
    expect(INITIAL_ATTRIBUTES.map((attribute) => attribute.key)).not.toContain('entryFee');
  });

  it('도서관에는 어린이 공간을 먼저 묻고 라임타임을 함께 받는다', () => {
    // 어린이 공간이 없으면 들어갈 수 있어도 갈 이유가 없습니다.
    expect(keysFor('library')[0]).toBe('kidsArea');
    expect(keysFor('library')).toEqual(expect.arrayContaining(['rhymeTime', 'noiseTolerance']));
  });

  it('라임타임은 필터로 만들지 않되 등록 폼에서는 접지 않는다', () => {
    // 자유 텍스트라 값이 제각각이어서 칩으로는 묶이지 않지만,
    // 도서관에 갈지 정하는 세 가지 중 하나라 접어두면 아무도 안 적습니다.
    const rhymeTime = INITIAL_ATTRIBUTES.find((attribute) => attribute.key === 'rhymeTime');

    expect(rhymeTime?.showInFilter).toBe(false);
    expect(rhymeTime?.importance).toBe('primary');
    expect(rhymeTime?.displaySpan).toBe('full');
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

  it('식당·카페에는 유모차 반입 바로 뒤에 여럿이 모일 자리를 묻는다', () => {
    /*
     * 엄마들끼리 만날 곳을 정할 때 매번 걸리는 것이 유모차 여러 대가
     * 들어갈 만큼 넓은 자리입니다. 구글 지도가 답하지 않는 질문이고,
     * 다녀온 사람은 눈으로 봤으니 확실히 압니다.
     *
     * 순서를 함께 검사합니다. 둘 다 "내 유모차가 저 안에 있을 수 있나"를
     * 묻는데 대수에서 갈리는 것이라, 떨어지면 그 대비가 안 보입니다.
     */
    for (const slug of ['restaurant', 'cafe']) {
      expect(keysFor(slug).slice(0, 2), `${slug}`).toEqual(['strollerIndoor', 'groupTable']);
    }

    /*
     * 이름이 유모차를 말해야 합니다.
     *
     * 「여럿이 모이기」였을 때, 이 항목이 왜 「들어가는 길」에 있는지가
     * 사용자에게 안 보였습니다. 묶음의 질문(「유모차를 끌고 들어갈 수
     * 있나요?」)이 답을 갖고 있는데 시트가 그 질문을 안 그리기 때문입니다.
     * 이름이 그 침묵을 메웁니다.
     */
    const groupTable = INITIAL_ATTRIBUTES.find((attribute) => attribute.key === 'groupTable');
    expect(groupTable?.label).toContain('유모차');
    expect(groupTable?.groupSlug).toBe('access');

    // 공원에는 묻지 않습니다. 야외라 자리가 문제가 되지 않습니다.
    for (const slug of ['park', 'library', 'museum']) {
      expect(keysFor(slug), `${slug}에 groupTable을 묻고 있습니다`).not.toContain('groupTable');
    }
  });

  it('카테고리마다 가장 결정적인 질문을 맨 앞에 둔다', () => {
    // 부모가 갈지 말지 정하는 정보가 맨 앞에 옵니다. 상세 화면 요약도
    // 이 순서를 따르므로 순서가 곧 중요도입니다.
    //
    // "결정적"이 무엇인지는 카테고리마다 다릅니다. 카페에서는 유모차를
    // 끌고 들어갈 수 있느냐지만, 공원에서는 아이가 뛰쳐나갈 수 있느냐입니다.
    // 그래서 특정 속성 이름이 아니라 무게로 검사합니다.
    for (const category of INITIAL_CATEGORIES) {
      const first = attributesForCategory(INITIAL_ATTRIBUTES, category.slug)[0];
      expect(first?.importance, `${category.slug}의 첫 질문이 primary가 아닙니다`).toBe('primary');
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

describe('속성 묶음', () => {
  const activeAttributes = INITIAL_ATTRIBUTES.filter((attribute) => attribute.isActive);

  it('묶음 slug가 중복되지 않는다', () => {
    const slugs = INITIAL_ATTRIBUTE_GROUPS.map((group) => group.slug);

    expect(new Set(slugs).size).toBe(slugs.length);
  });

  it('모든 속성이 실제로 있는 묶음을 가리킨다', () => {
    const known = new Set(INITIAL_ATTRIBUTE_GROUPS.map((group) => group.slug));

    for (const attribute of activeAttributes) {
      expect(known.has(attribute.groupSlug ?? ''), `${attribute.key}의 묶음이 없습니다`).toBe(true);
    }
  });

  it('놀거리와 알아둘 점이 섞여 있지 않다', () => {
    /*
     * 한때 한 묶음이었습니다. "가기 전에 준비할 것"이라는 뜻이었는데
     * 공원과 도서관을 넣으면서 "그곳에 뭐가 있나"가 섞여 들어왔습니다.
     * 같은 제목 아래에서 클래스는 "예약하고 가라"를, 공원은 "여기 모래밭
     * 있다"를 말하고 있었습니다.
     *
     * 공원에서 모래놀이와 물놀이는 그날 목적지를 정하는 정보입니다.
     * "그 밖의 것" 자루에 두면 훑는 눈이 건너뜁니다.
     */
    const groupOf = (key: string) =>
      INITIAL_ATTRIBUTES.find((attribute) => attribute.key === key)?.groupSlug;

    for (const key of ['sandPlay', 'waterPlay', 'rhymeTime']) {
      expect(groupOf(key), `${key}`).toBe('play');
    }
    // 앉아서 먹이고 물병 채우는 일은 놀거리가 아니라 돌봄입니다.
    for (const key of ['picnicTable', 'waterFountain']) {
      expect(groupOf(key), `${key}`).toBe('care');
    }
    for (const key of ['ageBands', 'noiseTolerance', 'durationMinutes', 'bookingRequired']) {
      expect(groupOf(key), `${key}`).toBe('plan');
    }
  });

  it('묶음마다 속한 속성이 하나 이상 있다', () => {
    // 빈 묶음의 제목은 정보가 아니라 잡음입니다.
    for (const group of INITIAL_ATTRIBUTE_GROUPS) {
      const members = activeAttributes.filter((attribute) => attribute.groupSlug === group.slug);
      expect(members.length, `${group.slug} 묶음이 비어 있습니다`).toBeGreaterThan(0);
    }
  });
});

describe('요약에 올릴 속성', () => {
  const primaryCount = (categorySlug: string) =>
    attributesForCategory(INITIAL_ATTRIBUTES, categorySlug).filter(
      (attribute) => attribute.importance === 'primary',
    ).length;

  it('카테고리마다 세 개 이상 네 개 이하다', () => {
    /*
     * 위아래를 다 막되 정확히 셋을 요구하지는 않습니다.
     *
     * 원래 상한이 3이었던 이유는 시트 맨 위 요약 알약 줄이었습니다.
     * "요약 줄이 세 줄이 되면 이미 요약이 아니다". 그 알약을 지웠으니
     * 그 이유도 함께 사라졌습니다. 지금 이 값을 읽는 곳은 등록 폼 하나이고,
     * 폼에서 질문이 셋이냐 넷이냐는 큰 차이가 아닙니다.
     *
     * 아래쪽은 그대로 막습니다. 도서관을 넣을 때 실제로 둘로 열렸습니다.
     * 폼이 그 카테고리에서만 유난히 빈약해 보입니다.
     *
     * 다섯을 넘으면 "다 묻지는 않는다"는 약속이 무너지므로 넷에서 끊습니다.
     */
    for (const category of INITIAL_CATEGORIES) {
      const allowed = OVER_BUDGET.get(category.slug) ?? 4;
      expect(primaryCount(category.slug), `${category.slug}`).toBeGreaterThanOrEqual(3);
      expect(primaryCount(category.slug), `${category.slug}`).toBeLessThanOrEqual(allowed);
    }
  });
});

/**
 * 넷을 넘기로 한 카테고리와 그 상한.
 *
 * 상한을 통째로 올리지 않고 여기 적는 이유는, 올리면 다음 카테고리가
 * 조용히 여섯이 되기 때문입니다. 예외는 예외인 채로 눈에 보여야 합니다.
 *
 * 실내놀이터가 다섯인 사정: 이 카테고리에서 "무엇을 하는 곳인가"에
 * 답하는 질문이 하나가 아니라 둘입니다(수영장·소프트플레이). 다른
 * 카테고리는 그 자리가 하나라, 넷이 실제로는 "정체 하나 + 돌봄 셋"인데
 * 여기서는 "정체 둘"부터 시작합니다.
 *
 * 그 위에 에어컨이 얹혔습니다. 런던은 에어컨이 당연하지 않고, 여름에
 * 실내에서 아이가 늘어지면 삼십 분 만에 나옵니다. 이 카테고리는 애초에
 * 실내에 오래 머물려고 가는 곳이라 그 정보가 방문의 성패를 정합니다.
 *
 * 실제로 그려서 재봤습니다 -- 402px에서 폼이 964px이 되어 「더 자세히
 * 알려주기」 버튼이 첫 화면 아래로 갑니다. 대신 마지막 칸이 화면 끝에
 * 반쯤 걸쳐 잘리는데, 잘린 칸은 스크롤하라는 가장 강한 신호입니다.
 * 넷이던 때는 861px에서 깔끔하게 끝나서 오히려 "이게 전부"로 읽혔습니다.
 *
 * 식당·카페가 다섯인 사정: 「유모차 여러 대」가 얹혔습니다. 나머지 넷은
 * 혼자 아이를 데리고 갈 때의 질문이고(들어갈 수 있나, 갈아 눕힐 데 있나,
 * 앉힐 의자 있나, 더위를 피할 수 있나) 이건 여럿이 만날 때의 질문이라,
 * 접으면 그 용도로는 값이 하나도 안 걸립니다. 다녀온 사람이 자리를 눈으로
 * 봤으니 답할 수 있다는 점도 다른 secondary들과 다릅니다.
 *
 * 여섯 번째가 필요해지면 그때는 예외를 늘리지 말고 무엇을 접을지
 * 정하세요. 이 목록이 길어지는 것 자체가 규칙이 틀렸다는 신호입니다.
 */
const OVER_BUDGET = new Map([
  ['indoorplay', 5],
  ['restaurant', 5],
  ['cafe', 5],
]);

describe('값을 사람 말로 바꾸는 규칙', () => {
  const active = INITIAL_ATTRIBUTES.filter((attribute) => attribute.isActive);

  it('이름에 단위를 괄호로 붙이지 않는다', () => {
    // 단위는 값을 그릴 때 붙는 것이지 이름의 일부가 아닙니다.
    // "소요 시간(분) 120" 같은 문장이 다시 나오지 않게 막습니다.
    for (const attribute of active) {
      expect(attribute.label, `${attribute.key}`).not.toMatch(/\(.*\)/);
    }
  });

  it('숫자 속성은 단위를 정의에 갖는다', () => {
    for (const attribute of active.filter((a) => a.type === 'number')) {
      expect(attribute.numberFormat?.storedUnit, `${attribute.key}`).toBeTruthy();
    }
  });

  it('예/아니오 속성은 각각의 말을 정의에 갖는다', () => {
    // "무료 입장 / 없음"처럼 이름과 값이 안 맞는 문장을 막습니다.
    for (const attribute of active.filter((a) => a.type === 'boolean')) {
      expect(attribute.booleanDisplay?.true.text, `${attribute.key}`).toBeTruthy();
      expect(attribute.booleanDisplay?.false.text, `${attribute.key}`).toBeTruthy();
    }
  });

  it('선택지마다 짧은 표현과 성격을 갖는다', () => {
    for (const attribute of active.filter((a) => a.type === 'select')) {
      for (const option of attribute.options ?? []) {
        expect(option.shortLabel, `${attribute.key}.${option.value}`).toBeTruthy();
        expect(option.tone, `${attribute.key}.${option.value}`).toBeTruthy();
      }
    }
  });
});

describe('필터 칩으로 그릴 값', () => {
  const active = INITIAL_ATTRIBUTES.filter((attribute) => attribute.isActive);

  /** 정의 전체에서 칩이 될 값을 긁어옵니다. `속성key:문구` 꼴로 정렬해 돌려줍니다. */
  const chips = active
    .flatMap((attribute) =>
      [
        ...(attribute.options ?? []),
        attribute.booleanDisplay?.true,
        attribute.booleanDisplay?.false,
      ].map((value) => ({ key: attribute.key, chip: value?.filterChip })),
    )
    .filter((entry) => entry.chip)
    .map((entry) => `${entry.key}:${entry.chip}`)
    .sort();

  it('시험 범위인 넷에만 붙어 있다', () => {
    /*
     * 목록을 통째로 박아둡니다. 칩 하나가 느는 것은 지도 위 띠가 두꺼워지는
     * 일이라, 속성을 손보다 곁다리로 늘어나면 안 됩니다. 늘릴 때는 이 줄을
     * 같이 고치게 두는 것이 곧 "그래도 되는지 한 번 더 보라"는 뜻입니다.
     */
    expect(chips).toEqual([
      'airConditioning:에어컨',
      'groupTable:단체모임 가능',
      'sandPlay:모래놀이',
      'waterPlay:물놀이',
    ]);
  });

  it('예약·입장료·적합 연령에는 붙이지 않는다', () => {
    /*
     * 셋 다 칩으로 만들면 조용히 거꾸로 도는 것들입니다.
     *
     * `bookingRequired`와 `freeAdmission`은 「좋은 소식」이 false 쪽입니다 --
     * 「예약」이라고 쓴 칩이 예약 없이 가도 되는 곳을 남기고, 「입장료」 칩이
     * 무료인 곳을 남깁니다. 읽는 사람은 정확히 반대로 이해합니다.
     *
     * `ageBands`는 좋고 나쁨이 아니라 「내 아이가 몇 살이냐」라 아예 다른
     * 축입니다. 켜고 끄는 칩으로 옮길 수 있는 물음이 아닙니다.
     */
    for (const key of ['bookingRequired', 'freeAdmission', 'ageBands']) {
      expect(chips.filter((entry) => entry.startsWith(`${key}:`)), key).toEqual([]);
    }
  });

  it('한 속성이 칩을 둘 이상 만들지 않는다', () => {
    // 「가능」과 「두어 대까지」가 같이 서면 둘 다 켠 상태가 무엇을 뜻하는지
    // 답이 없습니다. 한 속성은 한 질문이고, 칩은 그 질문 하나입니다.
    const keys = chips.map((entry) => entry.split(':')[0]);

    expect(new Set(keys).size).toBe(keys.length);
  });

  it('칩이 붙은 값은 필터로 쓰기로 한 속성의 것이다', () => {
    // 「필터에 안 쓴다」고 해놓고 칩 문구를 붙여두면 둘 중 어느 쪽이
    // 진짜인지 화면이 정하게 됩니다.
    for (const entry of chips) {
      const key = entry.split(':')[0];
      const attribute = INITIAL_ATTRIBUTES.find((candidate) => candidate.key === key);

      expect(attribute?.showInFilter, key).toBe(true);
    }
  });

  it('칩 문구는 짧다', () => {
    /*
     * 첫 방어선일 뿐입니다. 진짜 예산은 한 카테고리에 붙는 칩을 다 더한
     * 폭이고 그건 다음 자리에서 잽니다. 여기서 막는 것은 항목 이름을 그대로
     * 옮겨 적는 실수입니다 -- 「아이가 떠들어도 괜찮은 정도」는 13자이고,
     * 그 한 칩이 375px 화면의 60%를 먹습니다.
     */
    for (const entry of chips) {
      const chip = entry.split(':')[1];
      expect(chip.length, entry).toBeLessThanOrEqual(8);
    }
  });
});
