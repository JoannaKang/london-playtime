import type { ValidatedDraft } from '../shared/validateDraft';
import { postJson, type SubmitResult } from '../shared/postJson';

/**
 * 검증을 통과한 초안을 서버로 보냅니다.
 *
 * 보내는 일 자체는 postJson이 합니다. 실패를 어떻게 다루는지가 후기·정정과
 * 같아야 해서, 그 규칙을 한 곳에 둡니다.
 */

export type { SubmitFailure, SubmitResult, SubmitSuccess } from '../shared/postJson';

export type PlaceSubmitter = (draft: ValidatedDraft) => Promise<SubmitResult>;

/**
 * 서버 함수에 보냅니다.
 *
 * status와 id는 담지 않습니다. 서버가 정합니다. ValidatedDraft에 그 자리가
 * 아예 없어서 실수로 보낼 방법도 없습니다.
 */
export const postSubmission: PlaceSubmitter = (draft) => postJson('/api/places', draft);

/**
 * 관리자 토큰을 들고 보냅니다. 통과하면 승인 줄을 건너뛰고 바로 지도에 오릅니다.
 *
 * 토큰을 들고 있다는 것이 곧 권한이 아닙니다. 서버가 그 토큰으로 누구인지
 * 확인하고 ADMIN_EMAIL과 대조한 뒤에야 승인된 상태로 저장합니다. 화면은
 * 그 답을 받아 전할 뿐입니다.
 *
 * ---- 막히면 평소 경로로 되돌아갑니다 ----
 *
 * 접근 토큰은 한 시간이면 만료됩니다. 폼을 채우는 동안 그 시각이 지나는
 * 일이 실제로 일어나는데, 그때 "권한이 없어요"를 띄우고 끝내면 방금 적은
 * 장소가 통째로 사라집니다. 관리자가 아니게 됐을 뿐이지 장소가 틀린 것은
 * 아니므로, 평범한 제출로 다시 보내고 승인 줄에 세웁니다.
 *
 * 되돌아가는 것은 권한 문제(401·403)일 때뿐입니다. 내용이 틀렸거나(400)
 * 저장이 실패한(502) 것을 다시 보내면 같은 이유로 또 실패합니다.
 */
export async function postDirectSubmission(
  draft: ValidatedDraft,
  token: string,
): Promise<SubmitResult & { fellBack?: true }> {
  const direct = await postJson('/api/admin/places', draft, token);
  if (direct.ok) return { ok: true, approved: true };
  if (direct.status !== 401 && direct.status !== 403) return direct;

  const retried = await postSubmission(draft);
  return retried.ok ? { ok: true, fellBack: true } : retried;
}
