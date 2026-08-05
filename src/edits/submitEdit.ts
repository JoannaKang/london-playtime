import type { PlaceEditDraft } from '../shared/placeEdit';
import { postJson, type SubmitResult } from '../shared/postJson';

/**
 * 정정 제안을 서버로 보냅니다.
 *
 * 보내는 일 자체는 postJson이 합니다. 장소 제출·후기와 실패를 똑같이
 * 다뤄야 하기 때문입니다.
 *
 * place_edits에는 공개 쓰기 정책이 없어서 브라우저가 직접 넣는 길이 아예
 * 막혀 있습니다. 이 함수가 부르는 서버 함수만이 유일한 통로입니다.
 */

export type EditSubmitter = (draft: PlaceEditDraft) => Promise<SubmitResult>;

export const postEdit: EditSubmitter = (draft) => postJson('/api/edits', draft);
