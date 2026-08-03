import { emptyDraft, type PlaceDraft } from './placeDraft';
import { INITIAL_ATTRIBUTES, INITIAL_CATEGORIES } from './taxonomy';
import { validateDraft } from './validateDraft';

const validDraft = (overrides: Partial<PlaceDraft> = {}): PlaceDraft => ({
  ...emptyDraft(),
  location: { lat: 51.5296, lng: -0.0553 },
  name: 'Young V&A',
  address: 'E2 9PA',
  categorySlug: 'museum',
  summary: '아이가 직접 만지고 놀 수 있는 전시가 많아요.',
  ...overrides,
});

const check = (overrides: Partial<PlaceDraft> = {}) =>
  validateDraft(validDraft(overrides), INITIAL_CATEGORIES, INITIAL_ATTRIBUTES);

describe('validateDraft', () => {
  it('제대로 채운 초안을 통과시킨다', () => {
    const result = check();

    expect(result.fieldErrors).toEqual({});
    expect(result.value).toMatchObject({ name: 'Young V&A', categorySlug: 'museum' });
  });

  it('앞뒤 공백을 털어서 돌려준다', () => {
    const result = check({ name: '  Young V&A  ', address: ' E2 9PA ' });

    // 공백이 붙은 채로 저장되면 구글 지도 딥링크와 중복 판별이 어긋납니다.
    expect(result.value?.name).toBe('Young V&A');
    expect(result.value?.address).toBe('E2 9PA');
  });

  it('빈 초안의 오류를 한꺼번에 돌려준다', () => {
    const result = validateDraft(emptyDraft(), INITIAL_CATEGORIES, INITIAL_ATTRIBUTES);

    // 하나씩 알려주면 다섯 번 제출하고 다섯 번 거절당합니다.
    expect(Object.keys(result.fieldErrors).sort()).toEqual([
      'address',
      'categorySlug',
      'location',
      'name',
      'summary',
    ]);
    expect(result.value).toBeNull();
  });

  it('좌표가 없으면 막는다', () => {
    // 좌표 없는 장소는 지도에 찍을 수 없습니다. 저장하면 조용히 사라집니다.
    expect(check({ location: null }).fieldErrors.location).toBe('지도에서 위치를 먼저 정해주세요.');
  });

  it('등록 범위 밖 좌표를 막는다', () => {
    const result = check({ location: { lat: 48.858, lng: 2.295 } }); // 파리

    expect(result.fieldErrors.location).toContain('100km');
    expect(result.value).toBeNull();
  });

  it('근교 장소는 통과시킨다', () => {
    // Center Parcs Woburn Forest. 런던에서 63km입니다.
    expect(check({ location: { lat: 52.018, lng: -0.532 } }).fieldErrors.location).toBeUndefined();
  });

  it('없는 카테고리를 막는다', () => {
    expect(check({ categorySlug: 'nightclub' }).fieldErrors.categorySlug).toBeDefined();
  });

  it('내려간 카테고리를 막는다', () => {
    const retired = INITIAL_CATEGORIES.map((category) =>
      category.slug === 'museum' ? { ...category, isActive: false } : category,
    );

    // 운영자가 내린 분류로 새 장소가 들어오면, 지도에 뜨자마자 필터에서 사라집니다.
    const result = validateDraft(validDraft(), retired, INITIAL_ATTRIBUTES);
    expect(result.fieldErrors.categorySlug).toBeDefined();
  });

  it('너무 짧은 추천 이유를 막는다', () => {
    expect(check({ summary: '좋아요' }).fieldErrors.summary).toContain('조금만 더');
  });

  it('링크가 든 추천 이유를 막는다', () => {
    // 광고 제출은 거의 항상 링크를 답고 옵니다.
    expect(check({ summary: '여기 정말 좋아요 https://example.com' }).fieldErrors.summary).toBe(
      '추천 이유에는 링크를 넣을 수 없어요.',
    );
    expect(check({ summary: '예약은 mycafe.co.uk 에서 하세요' }).fieldErrors.summary).toBeDefined();
  });

  it('연락처가 든 추천 이유를 막는다', () => {
    const withNumbers = [
      '문의는 020 7946 0958 로 주세요',
      '예약 07700-900123 으로 하세요',
      '전화 +44 (0)20 7946 0958',
    ];

    for (const summary of withNumbers) {
      expect(check({ summary }).fieldErrors.summary).toBe('추천 이유에는 연락처를 넣을 수 없어요.');
    }
  });

  it('날짜나 시간을 연락처로 오해하지 않는다', () => {
    // 자릿수를 세지 않고 모양만 보면 이런 문장이 전부 걸립니다.
    expect(check({ summary: '2024 12 25 크리스마스에 갔는데 한산했어요.' }).fieldErrors.summary)
      .toBeUndefined();
    expect(check({ summary: '10:30 ~ 11:30 세션이 아이들한테 딱 맞아요.' }).fieldErrors.summary)
      .toBeUndefined();
  });

  it('정상적인 한국어 문장을 링크나 연락처로 오해하지 않는다', () => {
    // 걸러내다 진짜 제출을 막으면 검사가 없느니만 못합니다.
    const sentences = [
      '2층에 놀이방이 있고 3시쯤 가면 한산해요.',
      '기저귀 갈이대가 1층 화장실에 있어요.',
      '유모차 끌고 들어갈 수 있고 아이 의자도 2개 있어요.',
    ];

    for (const summary of sentences) {
      expect(check({ summary }).fieldErrors.summary).toBeUndefined();
    }
  });

  it('속성 오류는 필드 오류와 나눠서 돌려준다', () => {
    const result = check({ attributes: { highChair: true } });

    // 하이체어는 식당·카페 속성이라 뮤지엄에는 쓸 수 없습니다.
    expect(result.attributeErrors).toHaveLength(1);
    expect(result.fieldErrors).toEqual({});
    expect(result.value).toBeNull();
  });

  it('카테고리를 못 고른 상태에서는 속성을 따지지 않는다', () => {
    const result = check({ categorySlug: '', attributes: { highChair: true } });

    // 여기서 속성을 검사하면 전부 "이 카테고리에 쓸 수 없다"가 되어,
    // 정작 고쳐야 할 카테고리 오류가 파묻힙니다.
    expect(result.attributeErrors).toEqual([]);
    expect(result.fieldErrors.categorySlug).toBeDefined();
  });

  it('통과한 속성만 담아 돌려준다', () => {
    const result = check({ attributes: { changingTable: true, 없는키: 1 } });

    expect(result.attributeErrors).toHaveLength(1);
    expect(result.value).toBeNull();
  });

  it('status나 id를 받을 자리를 두지 않는다', () => {
    const result = check();

    // 익명 제출에서 클라이언트가 status를 정할 수 있으면 승인 절차가 없는 것과 같습니다.
    expect(result.value).not.toHaveProperty('status');
    expect(result.value).not.toHaveProperty('id');
  });
});
