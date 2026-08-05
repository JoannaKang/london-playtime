import { formatReviewDate } from './formatReviewDate';

/** 기기 시간대로 그 날 낮 한 시. 자정 경계에 걸리지 않게 잡습니다. */
const at = (year: number, month: number, day: number, hour = 13) =>
  new Date(year, month - 1, day, hour);

const now = at(2026, 8, 5);

describe('formatReviewDate', () => {
  it('오늘 것은 오늘이라고 쓴다', () => {
    expect(formatReviewDate(at(2026, 8, 5, 9).toISOString(), now)).toBe('오늘');
  });

  it('어제 것은 어제라고 쓴다', () => {
    expect(formatReviewDate(at(2026, 8, 4).toISOString(), now)).toBe('어제');
  });

  it('며칠 안쪽은 며칠 전이라고 쓴다', () => {
    expect(formatReviewDate(at(2026, 8, 3).toISOString(), now)).toBe('2일 전');
    expect(formatReviewDate(at(2026, 7, 31).toISOString(), now)).toBe('5일 전');
    expect(formatReviewDate(at(2026, 7, 30).toISOString(), now)).toBe('6일 전');
  });

  it('일주일이 지나면 연월로 바꾼다', () => {
    // "8개월 전"은 물놀이터가 열려 있었는지 아무 말도 하지 않지만
    // "2026년 7월"은 여름 정보였다고 말합니다.
    expect(formatReviewDate(at(2026, 7, 29).toISOString(), now)).toBe('2026년 7월');
    expect(formatReviewDate(at(2025, 8, 2).toISOString(), now)).toBe('2025년 8월');
  });

  it('올해 것에도 연도를 붙인다', () => {
    // 1월에 읽는 사람에게 "6월"만 쓰면 어느 해인지 알 수 없습니다.
    expect(formatReviewDate(at(2026, 3, 14).toISOString(), now)).toBe('2026년 3월');
  });

  it('자정을 넘겼는지로 세지, 지난 시간으로 세지 않는다', () => {
    // 어젯밤 열한 시 글은 오늘 새벽 한 시에 읽어도 어제 것입니다.
    const earlyMorning = at(2026, 8, 5, 1);
    expect(formatReviewDate(at(2026, 8, 4, 23).toISOString(), earlyMorning)).toBe('어제');
  });

  it('같은 날이면 몇 시간 전이든 오늘이다', () => {
    const lateNight = at(2026, 8, 5, 23);
    expect(formatReviewDate(at(2026, 8, 5, 0).toISOString(), lateNight)).toBe('오늘');
  });

  it('앞선 날짜는 오늘로 본다', () => {
    // 기기 시계가 어긋나 있으면 미래 값이 옵니다. "-1일 전"을 그리지 않습니다.
    expect(formatReviewDate(at(2026, 8, 9).toISOString(), now)).toBe('오늘');
  });

  it('해가 바뀌는 경계에서도 며칠 전으로 센다', () => {
    const newYear = at(2027, 1, 2);
    expect(formatReviewDate(at(2026, 12, 31).toISOString(), newYear)).toBe('2일 전');
  });

  it('못 읽는 값이면 아무것도 쓰지 않는다', () => {
    // "Invalid Date"를 화면에 내보내는 것보다 날짜 줄이 비는 편이 낫습니다.
    expect(formatReviewDate('', now)).toBe('');
    expect(formatReviewDate('언젠가', now)).toBe('');
  });
});
