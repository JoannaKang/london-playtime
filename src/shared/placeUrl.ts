/**
 * 장소 하나를 가리키는 주소.
 *
 * `/place/<id>` 한 가지만 씁니다. 물음표 형태(`/?place=<id>`)를 두지
 * 않습니다 -- 나중에 메신저 미리보기 카드를 붙이려면 크롤러가 보낸 요청만
 * 서버 함수로 돌려야 하는데(`docs/BACKLOG.md` I-1), 그 갈래는 경로로
 * 가르는 편이 훨씬 단순합니다. 주소를 둘 두면 그때 둘 다 갈라야 합니다.
 *
 * 서버 설정은 필요 없습니다. `vercel.json`이 모든 경로를 index.html로
 * 넘기고, `Root`는 /admin도 /privacy도 아니면 지도를 그립니다.
 */

const PREFIX = '/place/';

/**
 * 주소에서 장소 id를 꺼냅니다. 장소 주소가 아니면 null입니다.
 *
 * 끝의 빗금은 무시합니다. 메신저가 주소 뒤에 빗금을 붙이거나 사람이 손으로
 * 옮겨 적는 일이 있는데, 그것 하나로 못 찾는 장소가 되면 안 됩니다.
 * `Root.isAdminPath`가 같은 이유로 같은 일을 합니다.
 */
export function placeIdFromPath(pathname: string): string | null {
  if (!pathname.startsWith(PREFIX)) return null;

  const rest = pathname.slice(PREFIX.length).replace(/\/+$/, '');
  // 아래로 더 내려가는 주소는 우리 것이 아닙니다. /place/a/b는 장소 a가 아닙니다.
  if (!rest || rest.includes('/')) return null;

  try {
    return decodeURIComponent(rest);
  } catch {
    /*
     * 반쪽짜리 %가 섞이면 decodeURIComponent가 던집니다. 메신저에서 링크가
     * 잘리면 실제로 이런 모양이 옵니다. 여기서 안 잡으면 화면을 그리다 죽어서
     * 「못 찾았어요」가 아니라 흰 화면이 됩니다.
     */
    return null;
  }
}

/** 지도 안에서 주소창에 넣을 경로. */
export function placePath(id: string): string {
  return `${PREFIX}${encodeURIComponent(id)}`;
}

/**
 * 남에게 보낼 주소.
 *
 * `location.href`로 만들지 마세요. 지금 주소에 달린 것이 그대로 따라갑니다 --
 * 이 저장소에는 `?debug`가 있어서(`shared/debugMode.ts`), 디버그로 보던
 * 사람이 단톡방에 링크를 던지면 받는 사람 전원이 디버그 모드로 들어갑니다.
 *
 * 그래서 인자 이름이 origin입니다. 실수로 전체 주소를 넘겨도 절대 경로가
 * 앞의 질의와 해시를 밀어내지만, 그건 URL이 대신 막아주는 것이지 이 함수가
 * 약속한 것이 아닙니다.
 */
export function placeShareUrl(id: string, origin: string): string {
  return new URL(placePath(id), origin).toString();
}
