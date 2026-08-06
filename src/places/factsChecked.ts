/**
 * 시설 정보를 마지막으로 확인한 때를 사람의 말로 바꿉니다.
 *
 * 두 가지를 답합니다 -- 언제였나, 그리고 그게 오래된 것인가.
 *
 * ---- 왜 6개월인가 ----
 *
 * 너무 짧으면 거의 모든 장소가 "오래됐어요"가 되어 그 표시가 아무 뜻도
 * 없어집니다. 너무 길면 정작 낡은 정보를 안 잡습니다.
 *
 * 런던 기준으로 시설(기저귀 갈이대, 하이체어, 엘리베이터)은 그렇게 자주
 * 바뀌지 않습니다. 반대로 물놀이터 개장이나 운영 시간은 계절마다 달라집니다.
 * 그 사이 어디쯤이고, 반년이면 계절이 두 번 바뀝니다.
 */

/** 이 개월 수를 넘기면 오래된 것으로 봅니다. */
export const STALE_MONTHS = 6;

export interface FactsChecked {
  /** 화면에 그대로 쓸 문구. "2026년 8월 확인" */
  label: string;
  /** 확인한 지 오래됐는지. 화면이 이걸 보고 다르게 그립니다. */
  stale: boolean;
}

/**
 * 확인 시각을 문구와 판정으로 바꿉니다. 모르면 null입니다.
 *
 * null은 "확인한 적 없음"이 아니라 "알 수 없음"입니다. 아직 컬럼이 없는
 * 데이터베이스이거나 값이 깨진 경우인데, 어느 쪽이든 화면은 아무 말도 하지
 * 않는 편이 낫습니다. 모르면서 "오래됐어요"라고 하면 멀쩡한 정보를 의심하게
 * 만들고, "최근 확인"이라고 하면 없는 사실을 지어냅니다.
 */
export function describeFactsChecked(
  raw: string | undefined,
  now: Date = new Date(),
): FactsChecked | null {
  if (!raw) return null;

  const checked = new Date(raw);
  if (Number.isNaN(checked.getTime())) return null;

  /*
   * 미래 시각도 그냥 셉니다.
   *
   * 기기 시계가 틀렸거나 시간대가 어긋나면 개월 수가 음수로 나오는데,
   * 음수는 어차피 오래된 것이 될 수 없습니다. 따로 0으로 눌러주는 줄을
   * 뒀다가 지웠습니다 -- 있으나 없으나 결과가 같아서, 읽는 사람에게
   * 여기 무슨 사연이 있나 묻게 만들 뿐이었습니다.
   */
  return {
    label: `${checked.getFullYear()}년 ${checked.getMonth() + 1}월 확인`,
    stale: monthsBetween(checked, now) >= STALE_MONTHS,
  };
}

/**
 * 두 시각 사이의 개월 수.
 *
 * 날짜까지 봅니다. 달 번호만 빼면 1월 31일과 2월 1일이 한 달 차이가 되어,
 * 하루 지난 것이 한 달 지난 것으로 셉니다.
 */
function monthsBetween(from: Date, to: Date): number {
  const months =
    (to.getFullYear() - from.getFullYear()) * 12 + (to.getMonth() - from.getMonth());

  // 아직 그 달의 같은 날짜에 못 미쳤으면 한 달을 덜 센 것입니다.
  return to.getDate() < from.getDate() ? months - 1 : months;
}
