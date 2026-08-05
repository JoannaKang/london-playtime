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
