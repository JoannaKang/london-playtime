import type { AttributeDefinition } from '../src/shared/taxonomy';
import { parseAttributeCell } from './attributeCell';

const define = (overrides: Partial<AttributeDefinition>): AttributeDefinition => ({
  key: 'test',
  label: '테스트',
  type: 'boolean',
  categorySlugs: [],
  order: 1,
  isActive: true,
  showInFilter: true,
  ...overrides,
});

const boolean = define({ type: 'boolean' });
const number = define({ type: 'number' });
const text = define({ type: 'text' });
const select = define({
  type: 'select',
  options: [
    { value: 'welcome', label: '매장 안까지 가능' },
    { value: 'outside', label: '밖에 두어야 함' },
  ],
});
const multiselect = define({
  type: 'multiselect',
  options: [
    { value: 'baby', label: '0~12개월' },
    { value: 'toddler', label: '1~2세' },
  ],
});

describe('parseAttributeCell', () => {
  it('빈 칸은 오류가 아니라 모름으로 다룬다', () => {
    // 크라우드소싱이라 모든 칸이 채워지지 않습니다.
    expect(parseAttributeCell('', boolean)).toEqual({ kind: 'empty' });
    expect(parseAttributeCell('   ', boolean)).toEqual({ kind: 'empty' });
  });

  it('예/아니오를 여러 표기로 받는다', () => {
    for (const yes of ['Y', 'y', 'yes', 'TRUE', 'O', '1', '예', '있음']) {
      expect(parseAttributeCell(yes, boolean), yes).toEqual({ kind: 'value', value: true });
    }

    for (const no of ['N', 'no', 'false', 'X', '0', '아니오', '없음']) {
      expect(parseAttributeCell(no, boolean), no).toEqual({ kind: 'value', value: false });
    }
  });

  it('알 수 없는 예/아니오 표기는 무엇을 써야 하는지 알려준다', () => {
    expect(parseAttributeCell('아마도', boolean)).toEqual({ kind: 'invalid', expected: 'Y 또는 N' });
  });

  it('숫자를 읽고 숫자가 아니면 알려준다', () => {
    expect(parseAttributeCell('90', number)).toEqual({ kind: 'value', value: 90 });
    expect(parseAttributeCell('한시간', number)).toEqual({ kind: 'invalid', expected: '숫자' });
  });

  it('자유 텍스트는 다듬어서 그대로 쓴다', () => {
    expect(parseAttributeCell('  아침 일찍  ', text)).toEqual({ kind: 'value', value: '아침 일찍' });
  });

  it('선택지를 한국어 라벨로 쓸 수 있다', () => {
    // 사람이 코드값을 외워야 하는 시트는 실제로 쓰이지 않습니다.
    expect(parseAttributeCell('매장 안까지 가능', select)).toEqual({ kind: 'value', value: 'welcome' });
  });

  it('선택지를 코드값으로도 쓸 수 있다', () => {
    expect(parseAttributeCell('welcome', select)).toEqual({ kind: 'value', value: 'welcome' });
    expect(parseAttributeCell('WELCOME', select)).toEqual({ kind: 'value', value: 'welcome' });
  });

  it('없는 선택지를 쓰면 쓸 수 있는 값을 알려준다', () => {
    const result = parseAttributeCell('가끔 가능', select);

    expect(result).toEqual({ kind: 'invalid', expected: '매장 안까지 가능 / 밖에 두어야 함' });
  });

  it('여러 선택은 세로줄이나 쉼표로 나눈다', () => {
    expect(parseAttributeCell('0~12개월|1~2세', multiselect)).toEqual({
      kind: 'value',
      value: ['baby', 'toddler'],
    });
    expect(parseAttributeCell('baby, toddler', multiselect)).toEqual({
      kind: 'value',
      value: ['baby', 'toddler'],
    });
  });

  it('여러 선택에서 중복은 한 번만 담는다', () => {
    expect(parseAttributeCell('baby|baby', multiselect)).toEqual({ kind: 'value', value: ['baby'] });
  });

  it('여러 선택 중 하나라도 잘못되면 알려준다', () => {
    expect(parseAttributeCell('baby|없는값', multiselect).kind).toBe('invalid');
  });
});
