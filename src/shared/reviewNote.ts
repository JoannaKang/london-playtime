/**
 * 왜 지도에 올리지 않았는지.
 *
 * 카테고리·속성과 달리 이건 DB 정의 문서로 관리하지 않습니다. 사용자에게
 * 보이는 분류가 아니라 관리자 한 명이 자기 기억을 위해 남기는 메모라서,
 * 운영 중에 바뀔 이유가 없습니다. 그래서 여기 코드에 둡니다.
 *
 * 화면과 서버가 같은 목록을 봅니다. 두 벌로 두면 화면이 보내는 값을 서버가
 * 거절하거나, 반대로 서버가 통과시킨 값을 화면이 못 그리는 일이 생깁니다.
 * DB의 CHECK 제약(03_review.sql)도 이 넷과 같아야 합니다.
 */

export type ReviewNote = 'spam' | 'duplicate' | 'thin' | 'retired';

/**
 * 판정 화면이 고르게 하는 사유.
 *
 * retired는 여기 없습니다. 그건 대기 중인 제출을 거절하는 것이 아니라
 * 이미 승인해서 지도에 올라간 장소를 내리는 것이라, 누르는 자리가 다릅니다.
 */
export const REJECT_REASONS: { code: ReviewNote; label: string }[] = [
  { code: 'spam', label: '광고·스팸' },
  // 넷 중 유일하게 데이터입니다. 같은 곳이 세 번 들어왔다는 건 인기 신호입니다.
  { code: 'duplicate', label: '이미 있는 곳' },
  // 나중에 관리자가 직접 채워 살릴 후보가 됩니다.
  { code: 'thin', label: '정보가 부족함' },
];

/** 승인된 장소를 내릴 때 붙습니다. 문 닫았거나 정보가 틀린 경우입니다. */
export const RETIRED: ReviewNote = 'retired';

const ALL: ReviewNote[] = ['spam', 'duplicate', 'thin', 'retired'];

/** 받은 값이 우리가 아는 사유인지. 서버는 화면을 믿지 않고 다시 봅니다. */
export function readReviewNote(raw: unknown): ReviewNote | null {
  return ALL.find((note) => note === raw) ?? null;
}
