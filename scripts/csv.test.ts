import { parseCsv, toRecords } from './csv';

describe('parseCsv', () => {
  it('줄과 열로 나눈다', () => {
    expect(parseCsv('a,b\n1,2')).toEqual([
      ['a', 'b'],
      ['1', '2'],
    ]);
  });

  it('따옴표 안의 쉼표는 값의 일부로 둔다', () => {
    // 런던 주소에는 쉼표가 들어갑니다. 이걸 못 다루면 열이 밀립니다.
    const rows = parseCsv('name,address\nDishoom,"12 Upper St Martin\'s Lane, London WC2H 9FB"');

    expect(rows[1]).toEqual(['Dishoom', "12 Upper St Martin's Lane, London WC2H 9FB"]);
  });

  it('따옴표 두 개는 따옴표 한 글자로 읽는다', () => {
    expect(parseCsv('a\n"그는 ""안녕"" 이라고 했다"')[1]).toEqual(['그는 "안녕" 이라고 했다']);
  });

  it('따옴표 안의 줄바꿈은 값의 일부로 둔다', () => {
    expect(parseCsv('a,b\n"첫 줄\n둘째 줄",2')[1]).toEqual(['첫 줄\n둘째 줄', '2']);
  });

  it('윈도우 줄바꿈을 처리한다', () => {
    expect(parseCsv('a,b\r\n1,2')).toEqual([
      ['a', 'b'],
      ['1', '2'],
    ]);
  });

  it('엑셀이 붙이는 BOM을 걷어낸다', () => {
    // 남겨두면 첫 열 이름이 깨져서 그 열을 통째로 못 읽습니다.
    expect(parseCsv('﻿name,address\nDishoom,London')[0]).toEqual(['name', 'address']);
  });

  it('마지막 줄에 개행이 없어도 읽는다', () => {
    expect(parseCsv('a,b\n1,2\n')).toHaveLength(2);
    expect(parseCsv('a,b\n1,2')).toHaveLength(2);
  });

  it('빈 값을 유지한다', () => {
    expect(parseCsv('a,b,c\n1,,3')[1]).toEqual(['1', '', '3']);
  });
});

describe('toRecords', () => {
  it('첫 줄을 열 이름으로 삼아 짝지어 준다', () => {
    const records = toRecords(parseCsv('name,category\nDishoom,restaurant'));

    expect(records[0].values).toEqual({ name: 'Dishoom', category: 'restaurant' });
  });

  it('원본 줄 번호를 함께 준다', () => {
    // 오류가 났을 때 시트의 몇 번째 줄을 고쳐야 하는지 알려주기 위해서입니다.
    const records = toRecords(parseCsv('name\nA\nB'));

    expect(records.map((record) => record.line)).toEqual([2, 3]);
  });

  it('빈 줄은 건너뛴다', () => {
    // 스프레드시트로 편집하면 아래쪽에 빈 줄이 딸려오기 쉽습니다.
    const records = toRecords(parseCsv('name\nA\n\n,\nB'));

    expect(records.map((record) => record.values.name)).toEqual(['A', 'B']);
  });

  it('값의 앞뒤 공백을 다듬는다', () => {
    expect(toRecords(parseCsv('name\n  Dishoom  '))[0].values.name).toBe('Dishoom');
  });

  it('열이 모자란 줄은 빈 값으로 채운다', () => {
    const records = toRecords(parseCsv('a,b,c\n1'));

    expect(records[0].values).toEqual({ a: '1', b: '', c: '' });
  });

  it('내용 없는 파일이면 빈 목록이다', () => {
    expect(toRecords(parseCsv(''))).toEqual([]);
  });
});
