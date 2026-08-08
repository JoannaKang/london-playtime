/**
 * 서버 함수에 묶음 하나를 보냅니다.
 *
 * 장소 제출·후기·정정이 이걸 같이 씁니다. 셋이 실패를 똑같이 다뤄야 하기
 * 때문입니다 -- 적은 내용을 지우지 않고, 서버가 한국어로 말해주면 그대로
 * 전하고, ?debug일 때만 원인을 덧붙입니다. 세 벌로 두면 한 곳만 고쳐지고
 * 나머지는 옛 규칙으로 남습니다.
 *
 * 실패를 던지지 않고 결과로 돌려줍니다. 여기서 실패는 예외적인 일이
 * 아닙니다 -- 이동 중 모바일 데이터로 보내는 요청은 자주 끊깁니다. 흔한
 * 일을 예외로 다루면 부르는 쪽이 매번 try를 두르게 됩니다.
 */

export interface SubmitSuccess {
  ok: true;
  /**
   * 승인 줄을 건너뛰고 바로 지도에 올랐는지.
   *
   * 완료 화면의 문구가 이 값으로 갈립니다. 화면이 짐작하지 않고 실제로
   * 일어난 일을 받아 적게 하려고 결과에 담습니다 -- 관리자 경로로 보냈어도
   * 토큰이 만료돼 평소 경로로 되돌아갔으면 승인 대기가 맞습니다.
   */
  approved?: boolean;
}

export interface SubmitFailure {
  ok: false;
  /** 사용자에게 그대로 보여줄 한국어 문구입니다. */
  message: string;
  /**
   * 서버가 답한 상태 코드. 연결이 끊겼으면 없습니다.
   *
   * 화면에 보여주지 않습니다. 부르는 쪽이 "이건 다른 경로로 다시 해볼 만한
   * 실패인가"를 판단하는 데만 씁니다 -- 관리자 토큰이 만료돼 401이 온
   * 경우가 그렇습니다. 그때 제출을 통째로 잃으면 안 됩니다.
   */
  status?: number;
  /**
   * 무엇 때문에 실패했는지. 주소에 ?debug를 붙였을 때만 화면에 나옵니다.
   *
   * 폰에는 개발자 콘솔이 없어서 화면이 유일한 창구입니다. 서버가 우리
   * 메시지를 돌려주지 못한 경우 -- 함수가 배포되지 않았거나, 프록시가
   * 끼어들었거나, 죽은 경우 -- 사용자 문구만으로는 어느 쪽인지 알 수 없습니다.
   */
  detail?: string;
}

export type SubmitResult = SubmitSuccess | SubmitFailure;

/**
 * token을 주면 Authorization 헤더에 실어 보냅니다.
 *
 * 토큰을 여기서 만들지 않고 받기만 합니다. 이 함수는 누가 관리자인지
 * 모르고, 알아서도 안 됩니다 -- 그 판단은 서버가 토큰을 확인해서 합니다.
 */
export async function postJson(
  path: string,
  payload: unknown,
  token?: string,
): Promise<SubmitResult> {
  try {
    const response = await fetch(path, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(payload),
    });

    if (response.ok) return { ok: true };

    // 서버가 무엇이 문제인지 한국어로 알려주면 그대로 전합니다.
    // 우리가 다시 지어내면 서버가 아는 것보다 부정확해집니다.
    const message = await readMessage(response);
    if (message) return { ok: false, message, status: response.status };

    // 우리 서버가 만든 응답이 아닙니다. 함수가 배포되지 않았거나, 프록시가
    // 끼어들었거나, 죽은 경우입니다. 사용자 문구만으로는 구분이 안 됩니다.
    return {
      ok: false,
      message: blocked(response.status)
        ? '너무 빠르게 여러 번 보냈어요. 잠시 뒤 다시 보내주세요. 적은 내용은 그대로 있어요.'
        : '보내지 못했어요. 적은 내용은 그대로 있어요.',
      status: response.status,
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
}

/**
 * 문 앞에서 막힌 것인지.
 *
 * 여기까지 왔다는 것은 답에 우리 `{message}`가 없었다는 뜻입니다. 우리
 * 서버는 403을 공개 제출 경로에서 보내지 않으므로(그 자리는 `/api/admin/*`의
 * 관리자 확인 한 곳뿐입니다), 여기서 보는 403은 우리 코드에 닿기도 전에
 * 잘린 것입니다 -- 방화벽 속도 제한, 회사·공용 와이파이 필터, 통신사.
 *
 * 이 구분이 필요한 이유는 할 일이 다르기 때문입니다. 「보내지 못했어요」만
 * 보면 사람은 곧바로 다시 누르고, 그러면 같은 문에 또 막힙니다. 기다리면
 * 열린다는 것을 알아야 기다립니다.
 *
 * 429도 함께 봅니다. 우리 방화벽은 403으로 거절하도록 잡혀 있지만, 중간에
 * 낀 다른 것들은 429로 답하는 쪽이 표준입니다.
 */
function blocked(status: number): boolean {
  return status === 403 || status === 429;
}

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
