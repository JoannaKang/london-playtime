import { readSupabaseConfig, type SupabaseEnv } from '../data/supabaseConfig';

/**
 * 저장된 경로를 브라우저가 부를 수 있는 주소로 만듭니다.
 *
 * 후기 사진과 링크 썸네일이 같은 버킷을 씁니다. 경로 문자열만 받는 이유가
 * 그것입니다 -- 어느 쪽에서 왔든 여기서는 같은 일입니다. 버킷 이름을 두
 * 군데 적으면 옮길 때 한쪽만 바뀝니다.
 *
 * 후기 행에는 경로만 담깁니다. 승인 전에는 비공개 버킷에, 승인 뒤에는 공개
 * 버킷에 같은 경로로 있어서, 주소를 저장해두면 옮길 때마다 함께 고쳐야 하고
 * 한쪽만 바뀌면 그림이 깨집니다.
 *
 * 지도가 보는 것은 승인된 후기뿐이라 여기서는 공개 버킷만 압니다. 승인 화면은
 * 대기 버킷을 서명 주소로 봐야 하는데, 그건 서버가 만들어 건네므로 이 파일이
 * 알 필요가 없습니다.
 */

/** 05_storage.sql이 만든 공개 버킷과 같은 이름이어야 합니다. */
const PUBLIC_BUCKET = 'place-photos';

/**
 * 주소를 못 만들면 null입니다.
 *
 * 설정이 빠졌을 때 빈 문자열이나 반쯤 만든 주소를 돌려주면, img가 지금 페이지를
 * 다시 부르거나 깨진 그림을 그립니다. 없다고 말하면 부르는 쪽이 아예 안 그릴
 * 수 있습니다.
 */
export function publicPhotoUrl(path: string | undefined, env: SupabaseEnv): string | null {
  const config = readSupabaseConfig(env);
  if (!config || !path) return null;

  /*
   * 경로의 각 조각을 인코딩합니다.
   *
   * 우리가 만드는 경로는 연월과 UUID뿐이라 지금은 바뀔 것이 없습니다. 다만
   * 이 함수는 저장된 값을 받고, 저장된 값은 언젠가 다른 규칙으로 만들어질 수
   * 있습니다. 빗금은 폴더 구분이라 그대로 두고 조각만 감쌉니다.
   */
  const safe = path.split('/').map(encodeURIComponent).join('/');

  return `${config.url}/storage/v1/object/public/${PUBLIC_BUCKET}/${safe}`;
}
