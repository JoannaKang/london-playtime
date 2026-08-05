import { postJson, type SubmitResult } from '../shared/postJson';

/**
 * 방문 후기를 서버로 보냅니다.
 *
 * 보내는 일 자체는 postJson이 합니다. 장소 제출과 실패를 똑같이 다뤄야
 * 하기 때문입니다 -- 적은 내용을 지우지 않고, 서버가 한국어로 말해주면
 * 그대로 전합니다.
 */

export interface ReviewDraft {
  placeId: string;
  /** 10~300자. 화면이 먼저 보고 서버가 다시 봅니다. */
  body: string;
  /**
   * 이미 올려둔 사진의 경로. 최대 두 장이고 없어도 됩니다.
   *
   * 파일이 아니라 경로만 보냅니다. 파일은 서버 함수를 지나지 않고 저장소로
   * 곧장 갔습니다. 서버는 그 경로가 자기가 내준 자리인지만 다시 봅니다.
   */
  photos?: { path: string; width?: number; height?: number }[];
}

export type ReviewSubmitter = (draft: ReviewDraft) => Promise<SubmitResult>;

export const postReview: ReviewSubmitter = (draft) => postJson('/api/reviews', draft);
