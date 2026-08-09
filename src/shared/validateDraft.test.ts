import { emptyDraft, type PlaceDraft } from './placeDraft';
import { INITIAL_ATTRIBUTES, INITIAL_CATEGORIES } from './taxonomy';
import { validateCore, validateDraft, type CoreInput } from './validateDraft';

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
    expect(check({ location: null }).fieldErrors.location).toBe('지도를 움직여 핀을 장소에 맞춰주세요.');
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

  it('링크가 든 추천 이유를 막되 갈 곳을 알려준다', () => {
    // 광고 제출은 거의 항상 링크를 달고 옵니다. 그런데 릴스를 보고 온
    // 사람도 여기 걸립니다. 막기만 하면 그 사람은 막다른 길에 부딪혀
    // 정보를 통째로 버리고 떠납니다.
    expect(check({ summary: '여기 정말 좋아요 https://example.com' }).fieldErrors.summary).toMatch(
      /링크는 아래 「링크」 칸에 넣어주세요/,
    );
    expect(check({ summary: '예약은 mycafe.co.uk 에서 하세요' }).fieldErrors.summary).toBeDefined();
  });

  it('링크는 안 적어도 된다', () => {
    // 대다수 제출에는 링크가 없습니다. 그 사람들이 오류를 보면 안 됩니다.
    expect(check({ link: '' }).fieldErrors.link).toBeUndefined();
    expect(check({ link: '   ' }).fieldErrors.link).toBeUndefined();
  });

  it('적었는데 주소가 아니면 말해준다', () => {
    expect(check({ link: '그냥 글자' }).fieldErrors.link).toMatch(/https:\/\/ 로 시작하는/);
  });

  it('너무 길면 얼마까지 되는지 말해준다', () => {
    // "주소가 아니에요"라고만 하면 멀쩡한 주소를 넣은 사람이 무엇을
    // 고쳐야 하는지 알 수 없습니다. 길이는 고칠 수 있는 문제입니다.
    const long = `https://x.com/${'a'.repeat(600)}`;

    expect(check({ link: long }).fieldErrors.link).toMatch(/너무 길어요/);
  });

  it('http(s)가 아닌 링크를 막는다', () => {
    // 시트가 그리는 a 태그에 그대로 들어가면 누르는 사람의 브라우저에서 실행됩니다.
    expect(check({ link: 'javascript:alert(1)' }).fieldErrors.link).toBeDefined();
  });

  it('통과한 링크를 다듬어서 담는다', () => {
    const result = check({
      link: 'https://www.instagram.com/reel/Abc/?igsh=xyz',
    });

    // 다듬지 않고 적은 그대로 실어 보냅니다. 꼬리표를 떼고 배열로 만드는
    // 일은 저장하는 쪽이 합니다 -- 전선 위의 모양과 테이블의 모양은 다릅니다.
    expect(result.value?.link).toBe('https://www.instagram.com/reel/Abc/?igsh=xyz');
  });

  it('안 적었으면 빈 문자열이다', () => {
    // null이나 undefined를 보내면 서버가 trim을 부르다 죽습니다.
    expect(check({}).value?.link).toBe('');
  });

  it('연락처는 막지 않는다', () => {
    // 스팸은 관리자 승인에서 어차피 걸리고, 번호만 지우고 다시 보내면 그만입니다.
    // 반면 오탐은 도움이 되는 제출을 영영 잃습니다. 손해가 한쪽으로만 큽니다.
    const helpful = [
      '0207로 시작하는 번호로 미리 전화해두면 자리를 잡아줘요.',
      '2024 12 25 크리스마스에 갔는데 한산했어요.',
      '10:30 ~ 11:30 세션이 아이들한테 딱 맞아요.',
    ];

    for (const summary of helpful) {
      expect(check({ summary }).fieldErrors.summary).toBeUndefined();
    }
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

describe('링크 스킴', () => {
  it('도메인만 적어도 통과한다', () => {
    /*
     * 이걸 거절하면 보내기가 조용히 죽습니다. 실제로 한 사용자가 여기
     * 갇혔습니다 -- 확인 화면에는 링크 칸이 없어서 오류가 보이지도 않았습니다.
     */
    const result = check({ link: 'whatmothermade.co.uk' });

    expect(result.fieldErrors.link).toBeUndefined();
  });

  it('위험한 스킴은 여전히 거절한다', () => {
    // withScheme이 스킴 있는 값에 손대지 않아서 그 모양 그대로 걸립니다.
    const result = check({ link: 'javascript:alert(1)' });

    expect(result.fieldErrors.link).toBeTruthy();
  });
});

describe('validateCore', () => {
  const core = (overrides: Partial<CoreInput> = {}) =>
    validateCore({
      location: { lat: 51.5296, lng: -0.0553 },
      name: 'Young V&A',
      address: 'E2 9PA',
      summary: '아이가 직접 만지고 놀 수 있는 전시가 많아요.',
      ...overrides,
    });

  it('카테고리도 링크도 속성도 묻지 않는다', () => {
    // 승인 화면에서 오타를 고칠 때 쓰는 검사입니다. 고치지 않는 값을
    // 함께 요구하면, 관리자가 이름 한 글자를 바꾸려고 카테고리를 다시
    // 보내야 합니다.
    const result = core();

    expect(result.fieldErrors).toEqual({});
    expect(result.value).toEqual({
      location: { lat: 51.5296, lng: -0.0553 },
      name: 'Young V&A',
      address: 'E2 9PA',
      summary: '아이가 직접 만지고 놀 수 있는 전시가 많아요.',
    });
  });

  it('앞뒤 공백을 털어서 돌려준다', () => {
    expect(core({ name: '  Young V&A  ' }).value?.name).toBe('Young V&A');
  });

  it('빈 값의 오류를 한꺼번에 돌려준다', () => {
    const result = validateCore({ location: null, name: '', address: '', summary: '' });

    expect(Object.keys(result.fieldErrors).sort()).toEqual([
      'address',
      'location',
      'name',
      'summary',
    ]);
    expect(result.value).toBeNull();
  });

  it('런던 밖의 좌표를 막는다', () => {
    // 승인 화면에서도 같은 경계입니다. 관리자가 고친다고 서비스 범위가
    // 넓어지지는 않습니다.
    expect(core({ location: { lat: 53.4808, lng: -2.2426 } }).fieldErrors.location).toBeTruthy();
  });

  it('등록 폼과 같은 문장으로 거절한다', () => {
    /*
     * 두 화면이 같은 규칙을 다른 말로 설명하면, 어느 쪽이 진짜인지가
     * 문구마다 달라집니다. 같은 함수를 쓰고 있다는 사실을 여기서 못
     * 박습니다 -- 검사를 새로 짜서 옮기면 이 테스트가 먼저 깨집니다.
     */
    const short = '짧아요';

    expect(core({ summary: short }).fieldErrors.summary).toBe(
      check({ summary: short }).fieldErrors.summary,
    );
  });
});
