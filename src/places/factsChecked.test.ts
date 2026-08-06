import { describeFactsChecked, STALE_MONTHS } from './factsChecked';

const NOW = new Date('2026-08-06T12:00:00.000Z');

describe('describeFactsChecked', () => {
  it('언제 확인했는지 연월로 말한다', () => {
    const found = describeFactsChecked('2026-08-01T09:00:00.000Z', NOW);

    // 날짜까지 적으면 정밀해 보이지만, 시설 정보가 하루 단위로 바뀌지
    // 않습니다. 연월이면 판단에 충분합니다.
    expect(found?.label).toBe('2026년 8월 확인');
  });

  it('반년이 안 지났으면 오래된 것이 아니다', () => {
    const found = describeFactsChecked('2026-03-06T09:00:00.000Z', NOW);

    expect(found?.stale).toBe(false);
  });

  it('반년이 지나면 오래된 것으로 본다', () => {
    const found = describeFactsChecked('2026-02-06T09:00:00.000Z', NOW);

    // 정확히 6개월째부터입니다. 반년이면 계절이 두 번 바뀝니다.
    expect(STALE_MONTHS).toBe(6);
    expect(found?.stale).toBe(true);
  });

  it('하루 차이로 한 달이 되지 않는다', () => {
    /*
     * 달 번호만 빼면 1월 31일과 2월 1일이 한 달 차이가 됩니다. 그러면
     * 5개월 하고 하루 지난 장소가 6개월로 세어져 오래된 것이 됩니다.
     */
    const found = describeFactsChecked('2026-02-07T09:00:00.000Z', NOW);

    expect(found?.stale).toBe(false);
  });

  it('해를 넘겨도 제대로 센다', () => {
    const found = describeFactsChecked('2025-11-06T09:00:00.000Z', NOW);

    expect(found).toEqual({ label: '2025년 11월 확인', stale: true });
  });

  it('모르면 아무 말도 하지 않는다', () => {
    /*
     * null은 "확인한 적 없음"이 아니라 "알 수 없음"입니다. 모르면서
     * "오래됐어요"라고 하면 멀쩡한 정보를 의심하게 만들고, "최근 확인"이라고
     * 하면 없는 사실을 지어냅니다.
     */
    expect(describeFactsChecked(undefined, NOW)).toBeNull();
    expect(describeFactsChecked('', NOW)).toBeNull();
    expect(describeFactsChecked('언젠가', NOW)).toBeNull();
  });

  it('미래 시각은 오늘로 본다', () => {
    const found = describeFactsChecked('2027-01-01T09:00:00.000Z', NOW);

    // 기기 시계가 틀렸거나 시간대가 어긋난 경우입니다. "-5개월 전 확인"
    // 같은 문구를 그리느니 방금 확인한 것으로 두는 편이 덜 이상합니다.
    expect(found?.stale).toBe(false);
  });
});
