import type { ValidatedDraft } from '../shared/validateDraft';

/**
 * 검증을 통과한 초안을 서버로 보냅니다.
 *
 * 실패를 오류로 던지지 않고 결과로 돌려주는 이유는, 여기서 실패가 예외적인
 * 일이 아니기 때문입니다. 이동 중 모바일 데이터로 보내는 요청은 자주 끊깁니다.
 * 흔한 일을 예외로 다루면 부르는 쪽이 매번 try를 두르게 됩니다.
 */

export interface SubmitSuccess {
  ok: true;
}

export interface SubmitFailure {
  ok: false;
  /** 사용자에게 그대로 보여줄 한국어 문구입니다. */
  message: string;
  /**
   * 무엇 때문에 실패했는지. 주소에 ?debug를 붙였을 때만 화면에 나옵니다.
   *
   * 폰에는 개발자 콘솔이 없어서 화면이 유일한 창구입니다. 서버가 우리
   * 메시지를 돌려주지 못한 경우 — 함수가 배포되지 않았거나, 프록시가
   * 끼어들었거나, 죽은 경우 — 사용자 문구만으로는 어느 쪽인지 알 수 없습니다.
   */
  detail?: string;
}

export type SubmitResult = SubmitSuccess | SubmitFailure;

export type PlaceSubmitter = (draft: ValidatedDraft) => Promise<SubmitResult>;

/**
 * 서버 함수에 보냅니다.
 *
 * status와 id는 담지 않습니다. 서버가 정합니다. ValidatedDraft에 그 자리가
 * 아예 없어서 실수로 보낼 방법도 없습니다.
 */
export const postSubmission: PlaceSubmitter = async (draft) => {
  try {
    const response = await fetch('/api/places', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(draft),
    });

    if (response.ok) return { ok: true };

    // 서버가 무엇이 문제인지 한국어로 알려주면 그대로 전합니다.
    // 우리가 다시 지어내면 서버가 아는 것보다 부정확해집니다.
    const message = await readMessage(response);
    if (message) return { ok: false, message };

    // 우리 서버가 만든 응답이 아닙니다. 함수가 배포되지 않았거나, 프록시가
    // 끼어들었거나, 죽은 경우입니다. 사용자 문구만으로는 구분이 안 됩니다.
    return {
      ok: false,
      message: '보내지 못했어요. 적은 내용은 그대로 있어요.',
      detail: `HTTP ${response.status}`,
    };
  } catch (error) {
    // 네트워크가 끊긴 경우입니다. 사용자가 잘못한 것이 아니므로 그렇게 말합니다.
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
