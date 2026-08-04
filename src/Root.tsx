import { AdminPage } from './admin/AdminPage';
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
 * 들어오는 주소가 둘입니다.
 *
 *   /admin   보기 좋고 기억하기 쉽습니다. 다만 dist에 그런 파일이 없어서,
 *            서버가 "없는 주소는 index.html을 주라"고 알고 있어야 합니다.
 *            그 설정이 빠지면 404가 뜹니다.
 *
 *   /?admin  물음표 뒤는 파일 이름의 일부가 아닙니다. 서버는 언제나 /를
 *            찾아 index.html을 주고, 갈래는 브라우저가 정합니다.
 *            서버 설정이 하나도 필요 없습니다.
 *
 * 둘 다 받는 이유는 앞의 것이 배포 설정에 기대기 때문입니다. 실제로 그
 * 설정이 안 먹어 404를 봤고, 관리자가 로그인하려는 바로 그 순간에만 나타나는
 * 문제라서 대비를 하나 더 둡니다.
 */
export function isAdminPath(pathname: string, search = ''): boolean {
  if (new URLSearchParams(search).has('admin')) return true;
  return pathname.replace(/\/+$/, '') === '/admin';
}

export function Root({
  pathname = window.location.pathname,
  search = window.location.search,
}: {
  pathname?: string;
  search?: string;
}) {
  return isAdminPath(pathname, search) ? <AdminPage /> : <App />;
}
