/**
 * 사진 한 장을 올릴 자리를 내줍니다.
 *
 * 브라우저는 저장소에 직접 쓸 권한이 없습니다. 대신 서버가 "이 버킷의 이
 * 경로에 한 번" 만 허락하는 주소를 만들어 건네고, 브라우저는 그 주소로만
 * 올립니다. 공개 키에 쓰기 권한을 주지 않는다는 규칙이 저장소에서도 같습니다.
 *
 * ---- 경로에 사용자 입력을 섞지 않습니다 ----
 *
 * 장소 id를 폴더 이름으로 쓰면 보기에는 좋지만, 그 값은 클라이언트가 보내는
 * 것입니다. `../`를 섞어 버킷 밖을 가리키게 만드는 길이 열리고, 막으려면
 * 검사를 하나 더 붙여야 합니다. 어느 장소의 사진인지는 후기 행이 이미 알고
 * 있어서 경로가 알 필요가 없습니다.
 *
 * 그래서 받는 값이 없습니다. 누구나 불러 자리를 받아갈 수 있다는 뜻이지만,
 * 그 자리는 비공개 버킷이고 승인을 지나야 공개로 옮겨집니다. 버킷이 형식과
 * 크기도 봅니다. 남는 위험은 쓰이지 않은 파일이 쌓이는 것뿐이고, 그건 오래된
 * 대기 파일을 지우는 것으로 처리합니다.
 */

/** 올라오는 자리. 승인할 때 공개 버킷으로 옮깁니다. */
export const PENDING_BUCKET = 'place-photos-pending';

/** 승인된 사진이 사는 자리. */
export const PUBLIC_BUCKET = 'place-photos';

export interface SignedUpload {
  /** 버킷 안에서의 경로. 후기와 함께 서버로 다시 돌아옵니다. */
  path: string;
  /** 브라우저가 파일을 PUT할 전체 주소. 토큰이 들어 있습니다. */
  url: string;
}

export interface PhotoUploadResponse {
  status: number;
  body: { path?: string; url?: string; message?: string };
}

export interface PhotoUploadDeps {
  /**
   * 그 경로에 한 번 올릴 수 있는 주소를 만듭니다.
   *
   * 실패하면 저장소가 준 상태 번호를 함께 줍니다. 사유 자체는 사용자에게
   * 보내지 않지만 번호는 보냅니다 -- 폰에는 서버 로그를 볼 창구가 없어서,
   * 그 번호가 없으면 무엇이 잘못됐는지 물어볼 수조차 없습니다.
   */
  sign: (
    path: string,
  ) => Promise<{ ok: true; url: string } | { ok: false; detail: string; status?: number }>;
  /** 새 경로. 테스트에서 고정할 수 있게 받습니다. */
  newPath?: () => string;
  log?: (detail: string) => void;
}

export async function handlePhotoUpload(deps: PhotoUploadDeps): Promise<PhotoUploadResponse> {
  const path = (deps.newPath ?? defaultPath)();
  const result = await deps.sign(path);

  if (!result.ok) {
    deps.log?.(result.detail);
    /*
     * 사유를 그대로 전하지 않습니다. 버킷 이름과 키 설정이 들어 있습니다.
     * 대신 저장소가 준 상태 번호만 덧붙입니다. 숫자 하나로는 구조가 드러나지
     * 않고, 그것만으로도 버킷이 없는 것(404)과 권한(401·403)과 설정(400)이
     * 갈립니다.
     */
    const from = result.status ? ` (저장소 ${result.status})` : '';
    return { status: 502, body: { message: `사진을 올릴 준비를 못 했어요.${from}` } };
  }

  return { status: 200, body: { path, url: result.url } };
}

/**
 * 연월 폴더 아래 무작위 이름.
 *
 * 폴더를 나누는 이유는 나중에 지우기 위해서입니다. 승인되지 않은 채 남은
 * 파일은 계속 쌓이는데, 한 폴더에 다 들어 있으면 오래된 것만 골라내기가
 * 번거롭습니다. 연월로 나뉘어 있으면 폴더째 지웁니다.
 *
 * 이름을 무작위로 두는 이유는 짐작을 막기 위해서입니다. 순번이면 옆 번호를
 * 넣어 남의 대기 사진을 떠볼 수 있습니다.
 */
function defaultPath(): string {
  const now = new Date();
  const month = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
  return `${month}/${crypto.randomUUID()}.jpg`;
}
