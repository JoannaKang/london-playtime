import { CURRENT_PLACE_SCHEMA_VERSION, type Place } from '../shared/place';
import type { AttributeDefinition, AttributeType } from '../shared/taxonomy';
import { describeAttribute } from './describeAttribute';

const define = (type: AttributeType, overrides: Partial<AttributeDefinition> = {}): AttributeDefinition => ({
  key: 'target',
  label: '항목',
  type,
  categorySlugs: [],
  order: 1,
  isActive: true,
  showInFilter: true,
  ...overrides,
});

const withAttributes = (attributes: Place['attributes']): Place => ({
  id: 'a',
  schemaVersion: CURRENT_PLACE_SCHEMA_VERSION,
  name: 'Young V&A',
  address: 'London',
  location: { lat: 51.5, lng: -0.1 },
  categorySlug: 'museum',
  summary: '',
  attributes,
  tags: [],
  photos: [],
  status: 'approved',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
});

const show = (attributes: Place['attributes'], definition: AttributeDefinition) =>
  describeAttribute(withAttributes(attributes), definition);

describe('describeAttribute', () => {
  it('이름과 답을 따로 내준다', () => {
    // 한 문자열로 붙여 내주면 화면이 그걸 쪼갤 방법이 없습니다.
    const result = show({ target: 90 }, define('number', { label: '머무는 시간' }));

    expect(result.label).toBe('머무는 시간');
    expect(result.value).not.toContain('머무는 시간');
  });

  it('아무도 확인하지 않았으면 모름으로 표시한다', () => {
    const result = show({}, define('boolean', { label: '하이체어' }));

    expect(result.state).toBe('unknown');
    expect(result.value).toBe('');
  });

  it('없다는 답을 버리지 않는다', () => {
    // 직접 가서 확인한 정보입니다. 아무도 안 가본 곳과 같이 취급하면 안 됩니다.
    const result = show({ target: false }, define('boolean', { label: '기저귀 갈이대' }));

    expect(result.state).toBe('known');
    expect(result.value).toBe('없음');
  });

  it('예/아니오의 말을 정의에서 가져온다', () => {
    const admission = define('boolean', {
      label: '입장료',
      booleanDisplay: {
        true: { text: '무료', tone: 'positive' },
        false: { text: '유료', tone: 'neutral' },
      },
    });

    // "무료 입장 / 없음"이 아니라 "입장료 / 유료"라야 말이 됩니다.
    expect(show({ target: true }, admission)).toMatchObject({ value: '무료', tone: 'positive' });
    expect(show({ target: false }, admission)).toMatchObject({ value: '유료', tone: 'neutral' });
  });

  it('분 단위 숫자를 사람이 쓰는 말로 바꾼다', () => {
    const duration = define('number', {
      label: '머무는 시간',
      numberFormat: { storedUnit: 'minute', style: 'duration', approximate: true },
    });

    expect(show({ target: 45 }, duration).value).toBe('45분쯤');
    expect(show({ target: 90 }, duration).value).toBe('1시간 30분쯤');
    expect(show({ target: 120 }, duration).value).toBe('2시간쯤');
  });

  it('어림값 표시를 끄면 딱 떨어지게 말한다', () => {
    const duration = define('number', {
      numberFormat: { storedUnit: 'minute', style: 'duration' },
    });

    expect(show({ target: 120 }, duration).value).toBe('2시간');
  });

  it('화면이 모르는 표현 방식이면 값에 꼬리말만 붙인다', () => {
    // 정의가 데이터라서 화면보다 먼저 새 방식이 들어올 수 있습니다.
    const seats = define('number', {
      numberFormat: { storedUnit: 'seat', style: 'distance' as never, suffix: '석' },
    });

    expect(show({ target: 40 }, seats).value).toBe('40석');
  });

  it('선택지는 짧은 말을 값으로, 긴 말을 한 줄로 쓴다', () => {
    const lift = define('select', {
      label: '엘리베이터',
      options: [{ value: 'lift', label: '엘리베이터 있음', shortLabel: '있음', tone: 'positive' }],
    });
    const result = show({ target: 'lift' }, lift);

    // 이름이 옆에 있으면 "엘리베이터 / 있음", 없으면 "엘리베이터 있음".
    expect(result.value).toBe('있음');
    expect(result.headline).toBe('엘리베이터 있음');
  });

  it('나쁜 소식의 성격을 그대로 전한다', () => {
    const lift = define('select', {
      options: [{ value: 'stairsOnly', label: '계단만 있음', shortLabel: '계단만', tone: 'negative' }],
    });

    // 유모차를 끌고 도착한 다음에 계단을 만나는 건 되돌릴 수 없습니다.
    expect(show({ target: 'stairsOnly' }, lift).tone).toBe('negative');
  });

  it('여러 선택은 가운뎃점으로 나눈다', () => {
    const ages = define('multiselect', {
      label: '적합 연령',
      options: [
        { value: 'baby', label: '0~12개월' },
        { value: 'toddler', label: '1~2세' },
      ],
    });

    expect(show({ target: ['baby', 'toddler'] }, ages).value).toBe('0~12개월 · 1~2세');
  });

  it('고른 순서가 아니라 정의에 적힌 순서로 늘어놓는다', () => {
    const ages = define('multiselect', {
      label: '적합 연령',
      options: [
        { value: 'baby', label: '0~12개월' },
        { value: 'toddler', label: '1~2세' },
        { value: 'preschool', label: '3~5세' },
        { value: 'school', label: '6세 이상' },
      ],
    });

    /*
     * 저장된 배열은 사람이 화면에서 누른 순서 그대로입니다. 그걸 그대로
     * 그리면 나이가 뒤죽박죽인 줄이 나옵니다 -- 읽는 사람은 순서에서 뜻을
     * 찾는데 여기 순서에는 뜻이 없습니다. 실제로 지도에 그렇게 떴습니다.
     */
    expect(show({ target: ['preschool', 'school', 'baby', 'toddler'] }, ages).value).toBe(
      '0~12개월 · 1~2세 · 3~5세 · 6세 이상',
    );
  });

  it('고른 것만 그린다', () => {
    const ages = define('multiselect', {
      label: '적합 연령',
      options: [
        { value: 'baby', label: '0~12개월' },
        { value: 'toddler', label: '1~2세' },
        { value: 'preschool', label: '3~5세' },
        { value: 'school', label: '6세 이상' },
      ],
    });

    /*
     * 정의 순서로 늘어놓느라 정의를 훑는데, 거기서 고른 것만 남기는 것을
     * 빠뜨리면 "0~12개월만"인 장소가 전 연령으로 보입니다. 아이를 데리고
     * 갈지 정하는 값이라 그 거짓말이 비쌉니다.
     */
    expect(show({ target: ['school', 'baby'] }, ages).value).toBe('0~12개월 · 6세 이상');
  });

  it('같은 값을 두 번 골라도 한 번만 그린다', () => {
    const ages = define('multiselect', {
      label: '적합 연령',
      options: [
        { value: 'baby', label: '0~12개월' },
        { value: 'toddler', label: '1~2세' },
      ],
    });

    // 저장된 값이 어쩌다 겹쳐 있어도 화면이 같은 말을 두 번 하지 않습니다.
    expect(show({ target: ['toddler', 'baby', 'toddler'] }, ages).value).toBe(
      '0~12개월 · 1~2세',
    );
  });

  it('길어지는 값에는 자기 줄을 준다', () => {
    expect(show({ target: ['baby'] }, define('multiselect')).span).toBe('full');
    expect(show({ target: true }, define('boolean')).span).toBe('half');
  });

  it('정의에서 사라진 선택지는 모름으로 둔다', () => {
    // 코드값을 그대로 보여주느니 아무것도 보여주지 않는 편이 낫습니다.
    const lift = define('select', { options: [{ value: 'lift', label: '엘리베이터 있음' }] });

    expect(show({ target: 'removed' }, lift).state).toBe('unknown');
  });

  it('정의와 값의 종류가 어긋나면 모름으로 둔다', () => {
    expect(show({ target: '참' }, define('boolean')).state).toBe('unknown');
    expect(show({ target: true }, define('number')).state).toBe('unknown');
  });

  it('속한 묶음을 함께 알려준다', () => {
    const result = show({ target: true }, define('boolean', { groupSlug: 'care' }));

    expect(result.groupSlug).toBe('care');
  });
});
