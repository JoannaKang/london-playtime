import type { AttributeDefinition } from './taxonomy';
import { validateAttributes } from './validateAttributes';

const definitions: AttributeDefinition[] = [
  { key: 'strollerAccess', label: '유모차 진입 가능', type: 'boolean', categorySlugs: [], order: 1, isActive: true, showInFilter: true },
  { key: 'highChair', label: '하이체어', type: 'boolean', categorySlugs: ['restaurant'], order: 2, isActive: true, showInFilter: true },
  {
    key: 'noiseTolerance',
    label: '소음 허용도',
    type: 'select',
    options: [
      { value: 'relaxed', label: '전혀 눈치 안 보임' },
      { value: 'quiet', label: '조용히 해야 함' },
    ],
    categorySlugs: [],
    order: 3,
    isActive: true,
    showInFilter: true,
  },
  { key: 'ageRange', label: '적합 연령', type: 'text', categorySlugs: [], order: 4, isActive: true, showInFilter: false },
  { key: 'retired', label: '폐기된 속성', type: 'boolean', categorySlugs: [], order: 5, isActive: false, showInFilter: false },
  {
    key: 'stayMinutes',
    label: '머무는 시간',
    type: 'number',
    categorySlugs: [],
    order: 6,
    isActive: true,
    showInFilter: false,
    numberFormat: { storedUnit: 'minute', min: 5, max: 600 },
  },
  {
    key: 'floors',
    label: '층수',
    type: 'number',
    categorySlugs: [],
    order: 7,
    isActive: true,
    showInFilter: false,
  },
];

const validate = (input: Record<string, unknown>, categorySlug = 'restaurant') =>
  validateAttributes(input, definitions, categorySlug);

describe('validateAttributes', () => {
  it('정의에 맞는 값을 그대로 통과시킨다', () => {
    const result = validate({ strollerAccess: true, noiseTolerance: 'relaxed' });

    expect(result.errors).toEqual([]);
    expect(result.values).toEqual({ strollerAccess: true, noiseTolerance: 'relaxed' });
  });

  it('정의에 없는 키는 저장하지 않고 오류로 알린다', () => {
    const result = validate({ 사장님이_직접_넣은_광고: 'buy now' });

    expect(result.values).toEqual({});
    expect(result.errors).toHaveLength(1);
  });

  it('타입이 맞지 않는 값을 거부한다', () => {
    const result = validate({ strollerAccess: 'yes' });

    expect(result.values).toEqual({});
    expect(result.errors).toHaveLength(1);
  });

  it('select의 선택지에 없는 값을 거부한다', () => {
    const result = validate({ noiseTolerance: 'whatever' });

    expect(result.values).toEqual({});
    expect(result.errors).toHaveLength(1);
  });

  it('다른 카테고리 전용 속성을 거부한다', () => {
    const result = validate({ highChair: true }, 'museum');

    expect(result.values).toEqual({});
    expect(result.errors).toHaveLength(1);
  });

  it('비활성화된 속성은 오류 없이 조용히 버린다', () => {
    const result = validate({ retired: true, strollerAccess: true });

    expect(result.errors).toEqual([]);
    expect(result.values).toEqual({ strollerAccess: true });
  });

  it('올바른 값과 잘못된 값이 섞여도 올바른 값은 살린다', () => {
    const result = validate({ strollerAccess: true, noiseTolerance: 'invalid' });

    expect(result.values).toEqual({ strollerAccess: true });
    expect(result.errors).toHaveLength(1);
  });

  it('텍스트의 앞뒤 공백을 다듬고 빈 문자열은 거부한다', () => {
    expect(validate({ ageRange: '  0~3세  ' }).values).toEqual({ ageRange: '0~3세' });
    expect(validate({ ageRange: '   ' }).errors).toHaveLength(1);
  });

  it('지나치게 긴 텍스트를 거부한다', () => {
    const result = validate({ ageRange: 'a'.repeat(201) });

    expect(result.values).toEqual({});
    expect(result.errors).toHaveLength(1);
  });

  it('정의가 정한 범위 밖의 숫자를 거부한다', () => {
    // 분과 시간을 헷갈려 2를 적거나, 600분을 60000으로 적는 실수를 잡습니다.
    expect(validate({ stayMinutes: 4 }).errors).toHaveLength(1);
    expect(validate({ stayMinutes: 601 }).errors).toHaveLength(1);
    expect(validate({ stayMinutes: -30 }).errors).toHaveLength(1);
  });

  it('범위의 양 끝값은 받는다', () => {
    expect(validate({ stayMinutes: 5 }).values).toEqual({ stayMinutes: 5 });
    expect(validate({ stayMinutes: 600 }).values).toEqual({ stayMinutes: 600 });
  });

  it('범위를 정하지 않은 숫자는 유한하기만 하면 받는다', () => {
    // 속성마다 말이 되는 범위가 다릅니다. 정의가 말하지 않으면 검사도 없습니다.
    expect(validate({ floors: 99999 }).values).toEqual({ floors: 99999 });
    expect(validate({ floors: Number.NaN }).errors).toHaveLength(1);
    expect(validate({ floors: Number.POSITIVE_INFINITY }).errors).toHaveLength(1);
  });
});

describe('무엇을 고쳐야 하는지 알려주기', () => {
  it('범위를 문구에 그대로 적는다', () => {
    // 「값이 올바르지 않습니다」로는 무엇으로 고쳐야 맞는지 알 수 없습니다.
    // 숫자는 정의에서 읽습니다 -- 문구를 코드에 박으면 속성 하나 추가에
    // 배포가 붙습니다.
    expect(validate({ stayMinutes: 3 }).fieldErrors.stayMinutes).toBe(
      '5분에서 600분 사이로 적어주세요.',
    );
  });

  it('단위를 입력 칸과 같은 말로 쓴다', () => {
    // 칸 옆이 「분」인데 오류가 「600 이하로」면 같은 값을 두 이름으로
    // 부르는 셈입니다.
    expect(validate({ stayMinutes: 900 }).fieldErrors.stayMinutes).toContain('600분');
  });

  it('범위가 없는 숫자 칸에도 할 말이 있다', () => {
    // 층수에는 min도 max도 없습니다. 폼에서는 도달할 수 없지만 문구가
    // 비면 화면이 빈 붉은 줄을 그립니다.
    expect(validate({ floors: '3층' }).fieldErrors.floors).toBe('숫자로 적어주세요.');
  });

  it('칸 옆에는 이름을 다시 적지 않는다', () => {
    // 라벨이 바로 위에 있습니다. 이름을 또 적으면 두 번 읽힙니다.
    expect(validate({ stayMinutes: 3 }).fieldErrors.stayMinutes).not.toContain('머무는 시간');
  });

  it('칸이 안 보이는 자리에서는 이름을 단다', () => {
    // 서버 응답은 이 문장 하나로 혼자 서야 합니다.
    expect(validate({ stayMinutes: 3 }).errors[0]).toBe(
      '머무는 시간을 5분에서 600분 사이로 적어주세요.',
    );
  });

  it('받침에 맞는 조사를 고른다', () => {
    // 「하이체어은(는)」이 사용자에게 그대로 나가고 있었습니다.
    expect(validate({ highChair: 'yes' }).errors[0]).toMatch(/^하이체어를 /);
    expect(validate({ ageRange: '   ' }).errors[0]).toMatch(/^적합 연령을 /);
  });

  it('한글이 아닌 이름에는 조사를 짐작하지 않는다', () => {
    // 틀린 조사보다 괄호가 낫습니다.
    const english: AttributeDefinition[] = [
      { key: 'wifi', label: 'WiFi', type: 'boolean', categorySlugs: [], order: 1, isActive: true, showInFilter: false },
    ];

    expect(validateAttributes({ wifi: 'yes' }, english, 'cafe').errors[0]).toMatch(/^WiFi을\(를\) /);
  });

  it('고칠 수 있는 것만 칸에 붙인다', () => {
    /*
     * 「이 카테고리에 쓸 수 없다」와 「알 수 없는 속성」은 우리가 만든
     * 상태라 붙일 칸이 없습니다. 화면은 그런 값을 애초에 버립니다.
     */
    const result = validate({ stayMinutes: 3, 없는속성: true, highChair: true }, 'museum');

    expect(Object.keys(result.fieldErrors)).toEqual(['stayMinutes']);
    expect(result.errors).toHaveLength(3);
  });

  it('통과하면 아무 칸에도 붙지 않는다', () => {
    expect(validate({ stayMinutes: 90, highChair: true }).fieldErrors).toEqual({});
  });
});
