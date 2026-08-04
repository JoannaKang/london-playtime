import { AdminPage } from './admin/AdminPage';
import App from './App';

/**
 * 무엇을 그릴지 정하는 자리.
 *
 * 주소가 /admin이면 승인 화면, 아니면 지도입니다.
 *
 * react-router를 넣지 않습니다. 화면이 둘뿐이고 그 사이를 오가는 링크도
 * 없습니다. 관리자는 주소를 직접 치거나 홈 화면에 저장해두고, 부모들은
 * /admin이 있다는 것도 모릅니다. 갈래 하나에 라우터를 지고 갈 이유가
 * 없습니다.
 *
 * 지도 어디에도 /admin으로 가는 링크를 두지 않습니다. 링크를 두면 일반
 * 사용자의 시선과 탭 하나를 훔치는데, 그걸 쓸 사람은 세상에 한 명입니다.
 */

/**
 * 끝의 빗금을 무시합니다. /admin과 /admin/은 같은 곳입니다.
 * 주소를 손으로 치는 사람에게 빗금 하나로 다른 화면을 보여줄 이유가 없습니다.
 */
export function isAdminPath(pathname: string): boolean {
  return pathname.replace(/\/+$/, '') === '/admin';
}

export function Root({ pathname = window.location.pathname }: { pathname?: string }) {
  return isAdminPath(pathname) ? <AdminPage /> : <App />;
}
