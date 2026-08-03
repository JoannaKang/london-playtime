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
