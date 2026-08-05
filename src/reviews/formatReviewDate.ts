/**
 * 후기에 붙는 날짜.
 *
 * 일주일 안쪽은 상대 시각, 그 뒤는 연월입니다.
 *
 * 오래된 것에 "8개월 전"을 쓰지 않는 이유는 계절입니다. 이 서비스에서 월은
 * 곧 계절이고 계절은 정보입니다. 물놀이터·모래놀이·라임타임이 전부 계절을
 * 탑니다. "8개월 전"은 물놀이터가 열려 있었는지 아무 말도 하지 않지만,
 * "작년 8월"은 두 가지를 동시에 말합니다 — 여름 정보였다는 것, 그리고
 * 올여름은 다시 확인해야 한다는 것.
 *
 * 반대로 며칠 안쪽에서는 연월이 오히려 둔합니다. 어제 올라온 글에
 * "2026년 8월"이라고 쓰면 방금 소식이라는 사실이 사라집니다.
 *
 * 연도를 늘 붙입니다. 올해 것이라고 "6월"로 줄이면 1월에 읽는 사람에게
 * 거짓말이 됩니다.
 */

/** 이 안쪽은 "며칠 전", 밖은 연월입니다. */
const RECENT_DAYS = 7;

export function formatReviewDate(iso: string, now: Date = new Date()): string {
  const then = new Date(iso);
  // 못 읽는 값이면 아무것도 쓰지 않습니다. "Invalid Date"를 화면에 내보내는
  // 것보다 날짜 줄이 비는 편이 낫습니다.
  if (Number.isNaN(then.getTime())) return '';

  const days = daysBetween(then, now);

  /*
   * 앞선 날짜는 오늘로 봅니다.
   *
   * 기기 시계가 어긋나 있거나 서버와 시간대가 다르면 미래 값이 옵니다.
   * "-1일 전"을 그리느니 오늘로 두는 편이 낫습니다.
   */
  if (days <= 0) return '오늘';
  if (days === 1) return '어제';
  if (days < RECENT_DAYS) return `${days}일 전`;

  return `${then.getFullYear()}년 ${then.getMonth() + 1}월`;
}

/**
 * 며칠 지났는가.
 *
 * 시각이 아니라 날짜로 셉니다. 스물세 시간 전이 "0일 전"이 되면 어젯밤
 * 글이 오늘 것으로 읽힙니다. 자정을 기준으로 잘라야 사람이 세는 방식과
 * 같아집니다.
 *
 * 기기의 시간대를 씁니다. 런던에서 밤 열한 시에 쓴 글은 그 사람에게
 * 그날 것이지 UTC 기준 다음 날 것이 아닙니다.
 */
function daysBetween(then: Date, now: Date): number {
  const startOfDay = (date: Date) =>
    new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();

  // 서머타임이 걸친 구간은 하루가 23시간이나 25시간입니다. 나눗셈만 하면
  // 그 경계에서 하루가 밀리므로 반올림합니다.
  return Math.round((startOfDay(now) - startOfDay(then)) / 86_400_000);
}
