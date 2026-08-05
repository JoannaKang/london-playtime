import type { SubmitResult } from '../submit/submitPlace';

/**
 * 방문 후기를 서버로 보냅니다.
 *
 * 장소 제출과 같은 규칙입니다 — 실패를 던지지 않고 결과로 돌려줍니다.
 * 이동 중 모바일 데이터로 보내는 요청은 자주 끊기고, 흔한 일을 예외로
 * 다루면 부르는 쪽이 매번 try를 두르게 됩니다.
 *
 * 결과 타입을 같이 쓰는 이유는 두 화면이 실패를 똑같이 다뤄야 하기
 * 때문입니다. 적은 내용을 지우지 않고, 서버가 한국어로 말해주면 그대로
 * 전하고, ?debug일 때만 원인을 덧붙입니다.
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

export const postReview: ReviewSubmitter = async (draft) => {
  try {
    const response = await fetch('/api/reviews', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(draft),
    });

    if (response.ok) return { ok: true };

    // 서버가 무엇이 문제인지 한국어로 알려주면 그대로 전합니다.
    // 우리가 다시 지어내면 서버가 아는 것보다 부정확해집니다.
    const message = await readMessage(response);
    if (message) return { ok: false, message };

    /*
     * 우리 서버가 만든 응답이 아닙니다. 함수가 배포되지 않았거나, 프록시가
     * 끼어들었거나, 죽은 경우입니다. 폰에는 개발자 콘솔이 없어서 화면이
     * 유일한 창구라 상태 번호를 남깁니다.
     */
    return {
      ok: false,
      message: '보내지 못했어요. 적은 내용은 그대로 있어요.',
      detail: `HTTP ${response.status}`,
    };
  } catch (error) {
    return {
      ok: false,
      message: '연결이 끊겼어요. 적은 내용은 그대로 있어요.',
      detail: error instanceof Error ? error.message : String(error),
    };
  }
};

async function readMessage(response: Response): Promise<string | null> {
  try {
    const body: unknown = await response.json();
    if (typeof body === 'object' && body !== null && 'message' in body) {
      const { message } = body as { message: unknown };
      return typeof message === 'string' && message.length > 0 ? message : null;
    }
  } catch {
    // 본문이 JSON이 아닙니다. 서버가 죽었거나 프록시가 끼어든 경우입니다.
  }
  return null;
}
