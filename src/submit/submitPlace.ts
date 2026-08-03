import type { ValidatedDraft } from '../shared/validateDraft';

/**
 * 검증을 통과한 초안을 서버로 보냅니다.
 *
 * 지금은 보내지 않고 콘솔에 적기만 합니다. 서버 함수가 아직 없어서인데,
 * 그렇다고 폼을 미완성으로 두지 않으려고 이 자리를 먼저 만들어 둡니다.
 * 이렇게 하면 흐름 전체를 끝에서 끝까지 확인할 수 있고, 나중에 이 함수
 * 하나만 갈아끼우면 됩니다.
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
}

export type SubmitResult = SubmitSuccess | SubmitFailure;

export type PlaceSubmitter = (draft: ValidatedDraft) => Promise<SubmitResult>;

/** 서버가 붙기 전까지 쓰는 임시 구현입니다. */
export const logSubmission: PlaceSubmitter = async (draft) => {
  // 폰에서는 콘솔을 볼 수 없지만, 이 단계에서 확인하는 사람은 개발자입니다.
  console.info('[제출]', draft);
  return { ok: true };
};

/**
 * 서버 함수에 보냅니다. api/places가 생기면 이걸 씁니다.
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
    const detail = await readMessage(response);
    return { ok: false, message: detail ?? '보내지 못했어요. 적은 내용은 그대로 있어요.' };
  } catch {
    // 네트워크가 끊긴 경우입니다. 사용자가 잘못한 것이 아니므로 그렇게 말합니다.
    return { ok: false, message: '연결이 끊겼어요. 적은 내용은 그대로 있어요.' };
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
