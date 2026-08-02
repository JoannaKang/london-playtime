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

const describe_ = (attributes: Place['attributes'], definition: AttributeDefinition) =>
  describeAttribute(withAttributes(attributes), definition);

describe('describeAttribute', () => {
  it('값이 없으면 아무것도 보여주지 않는다', () => {
    // 아직 아무도 확인하지 않은 항목을 "없음"으로 보여주면 거짓말이 됩니다.
    expect(describe_({}, define('boolean', { label: '하이체어' }))).toBeNull();
  });

  it('예/아니오는 참일 때만 이름을 보여준다', () => {
    const highChair = define('boolean', { key: 'highChair', label: '하이체어' });

    expect(describe_({ highChair: true }, highChair)).toBe('하이체어');
    expect(describe_({ highChair: false }, highChair)).toBeNull();
  });

  it('선택지는 코드값 대신 사람이 읽는 이름을 쓴다', () => {
    const lift = define('select', {
      key: 'liftAccess',
      label: '엘리베이터',
      options: [{ value: 'lift', label: '엘리베이터 있음' }],
    });

    expect(describe_({ liftAccess: 'lift' }, lift)).toBe('엘리베이터 있음');
  });

  it('여러 선택은 이름을 나열한다', () => {
    const ages = define('multiselect', {
      key: 'ageBands',
      label: '적합 연령',
      options: [
        { value: 'baby', label: '0~12개월' },
        { value: 'toddler', label: '1~2세' },
      ],
    });

    expect(describe_({ ageBands: ['baby', 'toddler'] }, ages)).toBe('적합 연령 0~12개월, 1~2세');
  });

  it('빈 목록은 보여주지 않는다', () => {
    const ages = define('multiselect', { key: 'ageBands', options: [{ value: 'baby', label: '0~12개월' }] });

    expect(describe_({ ageBands: [] }, ages)).toBeNull();
  });

  it('숫자와 자유 입력은 이름과 함께 보여준다', () => {
    expect(describe_({ target: 90 }, define('number', { label: '소요 시간(분)' }))).toBe('소요 시간(분) 90');
    expect(describe_({ target: '오전' }, define('text', { label: '추천 시간' }))).toBe('추천 시간 오전');
  });

  it('정의에서 사라진 선택지는 건너뛴다', () => {
    // 운영 중 선택지를 빼면 예전 값이 장소에 남아 있습니다.
    const lift = define('select', { options: [{ value: 'lift', label: '엘리베이터 있음' }] });

    expect(describe_({ target: 'removed' }, lift)).toBeNull();
  });

  it('여러 선택 중 사라진 값만 빼고 보여준다', () => {
    const ages = define('multiselect', { options: [{ value: 'baby', label: '0~12개월' }] });

    expect(describe_({ target: ['baby', 'removed'] }, ages)).toBe('항목 0~12개월');
  });

  it('정의와 값의 종류가 어긋나면 건너뛴다', () => {
    expect(describe_({ target: '참' }, define('boolean'))).toBeNull();
    expect(describe_({ target: true }, define('number'))).toBeNull();
  });
});
