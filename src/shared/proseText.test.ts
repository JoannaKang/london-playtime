import { checkProse, MAX_PROSE, MIN_PROSE } from './proseText';

describe('checkProse', () => {
  it('쓸 만한 길이의 한국어 문장은 통과시킨다', () => {
    expect(checkProse('놀이터가 그늘에 있어서 한여름에도 놀 수 있어요.')).toBeNull();
  });

  it('빈 값과 너무 짧은 것을 구분한다', () => {
    // 아무것도 안 쓴 사람과 "좋아요"만 쓴 사람에게 할 말이 다릅니다.
    expect(checkProse('')).toBe('empty');
    expect(checkProse('좋아요')).toBe('short');
  });

  it('경계값을 통과시킨다', () => {
    // 딱 맞는 길이를 거절하면 사람은 이유를 모른 채 글자를 지웠다 늘렸다 합니다.
    expect(checkProse('가'.repeat(MIN_PROSE))).toBeNull();
    expect(checkProse('가'.repeat(MAX_PROSE))).toBeNull();
    expect(checkProse('가'.repeat(MIN_PROSE - 1))).toBe('short');
    expect(checkProse('가'.repeat(MAX_PROSE + 1))).toBe('long');
  });

  it('링크를 막는다', () => {
    // 광고 제출의 본체는 링크입니다.
    expect(checkProse('여기 좋아요 https://mycafe.example 에서 예약하세요')).toBe('link');
    expect(checkProse('예약은 www.mycafe.co.uk 에서 하세요 정말 좋아요')).toBe('link');
    expect(checkProse('자세한 건 mycafe.co.uk 보세요 아이 데리고 가기 좋아요')).toBe('link');
  });

  it('전화번호는 막지 않는다', () => {
    /*
     * 숫자 패턴을 대면 진짜 도움이 되는 제출이 막힙니다. 그분은 영문을 모른 채
     * 포기하고 그 정보는 영영 안 들어옵니다. 반면 스팸은 승인에서 어차피
     * 걸리고 번호만 지워 다시 보내면 그만이라, 막아도 광고는 안 막힙니다.
     */
    expect(checkProse('0207로 시작하는 번호로 미리 전화해두면 자리 잡아줘요.')).toBeNull();
  });

  it('앞뒤 공백을 스스로 털지 않는다', () => {
    /*
     * 부르는 쪽이 미리 텁니다. 여기서 털면 검사한 값과 저장하는 값이 달라져서,
     * 아슬아슬하게 통과한 글이 저장될 때 다시 길어집니다.
     */
    expect(checkProse('   ')).toBe('short');
    expect(checkProse(`${'가'.repeat(MAX_PROSE)} `)).toBe('long');
  });
});
