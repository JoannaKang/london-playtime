import { readReviewNote, REJECT_REASONS, RETIRED } from './reviewNote';

describe('readReviewNote', () => {
  it('아는 사유만 통과시킨다', () => {
    // 서버는 화면을 믿지 않고 다시 봅니다. 폼을 거치지 않고 부르는 길이
    // 언제나 열려 있습니다.
    expect(readReviewNote('duplicate')).toBe('duplicate');
    expect(readReviewNote('retired')).toBe('retired');
    expect(readReviewNote('아무거나')).toBeNull();
    expect(readReviewNote(undefined)).toBeNull();
    expect(readReviewNote({ code: 'spam' })).toBeNull();
  });
});

describe('REJECT_REASONS', () => {
  it('화면에는 내리기를 섞지 않는다', () => {
    // retired는 대기 중인 제출을 거절하는 것이 아니라 이미 지도에 올라간
    // 장소를 내리는 것이라, 누르는 자리가 다릅니다.
    expect(REJECT_REASONS.map((reason) => reason.code)).toEqual(['spam', 'duplicate', 'thin']);
    expect(REJECT_REASONS.map((reason) => reason.code)).not.toContain(RETIRED);
  });

  it('고르는 값은 모두 서버가 아는 값이다', () => {
    // 화면이 보내는 값을 서버가 거절하면 관리자는 이유를 알 수 없습니다.
    for (const { code } of REJECT_REASONS) {
      expect(readReviewNote(code)).toBe(code);
    }
  });
});
