/**
 * 진단용 문구를 보여줄지.
 *
 * 이 서비스는 사실상 폰 전용이고, 폰에는 개발자 콘솔이 없습니다. 그래서
 * 무언가 안 될 때 원인을 알 수 있는 창구가 화면밖에 없습니다. 지도 키 문제도,
 * Places 쿼터 문제도 화면에 띄우고 나서야 찾았습니다.
 *
 * 그렇다고 늘 띄워둘 수는 없습니다. 대개 영문 오류 문장이라 이 서비스를 쓰는
 * 부모에게는 읽을 수 없는 글자이고, 프로젝트 번호 같은 내부 값이 섞여 나옵니다.
 * 그래서 감추는 대신 스위치를 답니다 — 주소 끝에 ?debug를 붙입니다.
 */
export function debugEnabled(): boolean {
  if (typeof window === 'undefined') return false;
  return new URLSearchParams(window.location.search).has('debug');
}
