import { AdminPage } from './admin/AdminPage';
import { PrivacyPage } from './legal/PrivacyPage';
import App from './App';

/**
 * 무엇을 그릴지 정하는 자리.
 *
 * react-router를 넣지 않습니다. 화면이 둘뿐이고 그 사이를 오가는 링크도
 * 없습니다. 관리자는 주소를 직접 치거나 홈 화면에 저장해두고, 부모들은
 * 관리자 화면이 있다는 것도 모릅니다. 갈래 하나에 라우터를 지고 갈 이유가
 * 없습니다.
 *
 * 지도 어디에도 관리자 화면으로 가는 링크를 두지 않습니다. 링크를 두면 일반
 * 사용자의 시선과 탭 하나를 훔치는데, 그걸 쓸 사람은 세상에 한 명입니다.
 */

/**
 * 들어오는 길이 셋입니다.
 *
 *   /admin      보기 좋고 기억하기 쉽습니다. 다만 dist에 그런 파일이 없어서,
 *               서버가 "없는 주소는 index.html을 주라"고 알고 있어야 합니다.
 *
 *   /?admin     물음표 뒤는 파일 이름의 일부가 아닙니다. 서버는 언제나 /를
 *               찾아 index.html을 주므로 설정이 필요 없습니다.
 *
 *   # 뒤에 토큰  로그인 링크를 누르고 돌아온 경우입니다.
 *
 * 셋째가 왜 필요한가. Supabase는 우리가 보낸 "돌아올 주소"를 허용 목록에
 * 있을 때만 따릅니다. 없으면 조용히 무시하고 Site URL로 보냅니다. 그러면
 * 토큰이 지도 화면에 떨어지고 아무도 안 읽어서, 로그인이 영영 완성되지
 * 않습니다. 실제로 그렇게 됐습니다.
 *
 * 주소가 어디로 떨어지든 토큰이 함께 왔으면 관리자 화면을 엽니다. 실패
 * 사유가 왔을 때도 마찬가지입니다 — 지도를 보여주면 왜 로그인이 안 됐는지
 * 알 방법이 없습니다.
 *
 * 위험하지 않습니다. 이 화면은 가리개일 뿐이고, 실제 방어선은 서버가 토큰을
 * 확인하고 ADMIN_EMAIL과 대조하는 것입니다.
 */
export function isAdminPath(pathname: string, search = '', hash = ''): boolean {
  if (isAuthCallback(hash)) return true;
  if (new URLSearchParams(search).has('admin')) return true;

  // 끝의 빗금을 무시합니다. 주소를 손으로 치는 사람에게 빗금 하나로 다른
  // 화면을 보여줄 이유가 없습니다.
  return pathname.replace(/\/+$/, '') === '/admin';
}

/**
 * 개인정보처리방침 자리인지.
 *
 * 관리자 화면과 달리 이쪽은 **밖에서 주소로 바로 들어옵니다.** 구글 폼과
 * 등록 폼에서 링크로 걸고, 나중에 구글맵 약관 확인이나 ICO 문의에도 이
 * 주소를 댑니다. 그래서 주소가 변하면 안 되고, `/privacy` 하나로 고정합니다.
 *
 * `?admin`처럼 물음표 형태를 두지 않습니다. 관리자 화면은 `/admin`이 404가
 * 났을 때 쓸 뒷문이 필요했지만, 이 페이지는 지금 rewrite 설정으로 잘 열리고
 * 뒷문이 하나 더 있으면 남에게 알려줄 주소가 둘이 됩니다.
 */
export function isPrivacyPath(pathname: string): boolean {
  return pathname.replace(/\/+$/, '') === '/privacy';
}

/** Supabase가 토큰이나 실패 사유를 # 뒤에 붙여 보냈는지. */
function isAuthCallback(hash: string): boolean {
  const params = new URLSearchParams(hash.startsWith('#') ? hash.slice(1) : hash);
  return params.has('access_token') || params.has('error_code') || params.has('error');
}

export function Root({
  pathname = window.location.pathname,
  search = window.location.search,
  hash = window.location.hash,
}: {
  pathname?: string;
  search?: string;
  hash?: string;
}) {
  /*
   * 관리자 판정을 먼저 합니다. 로그인 링크는 토큰을 # 뒤에 붙여 「지금 있던
   * 자리」로 돌아오는데, 방침 페이지를 보다 로그인했다면 그 자리가 /privacy가
   * 됩니다. 방침을 먼저 보면 토큰이 읽히지 않고 로그인이 영영 안 끝납니다.
   */
  if (isAdminPath(pathname, search, hash)) return <AdminPage />;
  if (isPrivacyPath(pathname)) return <PrivacyPage />;
  return <App />;
}
