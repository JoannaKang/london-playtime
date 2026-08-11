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
 * 주소에 싣는 짧은 코드.
 *
 * uuid를 통째로 실으면 `/place/a5c6bac9-9a7c-4594-9b84-59abd17c3b69`가 됩니다.
 * 단톡방에서 이 길이는 「누가 보낸 것」이 아니라 「어디서 긁어온 것」으로
 * 읽힙니다. 실제로 스팸 같아 보인다는 말을 듣고 줄였습니다.
 *
 * 첫 마디만 씁니다. uuid는 그게 여덟 자리이고, 사람이 붙인 id는 첫 낱말이
 * 됩니다. 여덟 자리면 승인 장소가 지금의 천 배가 되어도 겹칠 일이 없습니다.
 * 겹치면 아래 matchesPlaceCode를 쓰는 쪽이 「못 찾음」으로 처리합니다 --
 * 엉뚱한 장소를 여는 것보다 낫습니다.
 */
export function placeCode(id: string): string {
  const first = id.split('-')[0];
  return first || id;
}

/**
 * 이 장소가 그 코드가 가리키는 곳인가.
 *
 * 전체 id도 그대로 받습니다. 짧게 줄이기 전에 나간 링크가 이미 단톡방에
 * 돌아다니고 있고, 그 링크를 죽이면 우리가 못 고치는 자리에서 깨집니다.
 *
 * 뒤에 빗금 대신 붙임표를 붙여 봅니다. 그냥 startsWith로 두면 코드 `london`이
 * `londonfields`까지 잡습니다.
 */
export function matchesPlaceCode(id: string, code: string): boolean {
  return id === code || id.startsWith(`${code}-`);
}

/**
 * 주소에서 장소 id를 꺼냅니다. 장소 주소가 아니면 null입니다.
 *
 * 끝의 빗금은 무시합니다. 메신저가 주소 뒤에 빗금을 붙이거나 사람이 손으로
 * 옮겨 적는 일이 있는데, 그것 하나로 못 찾는 장소가 되면 안 됩니다.
 * `Root.isAdminPath`가 같은 이유로 같은 일을 합니다.
 */
export function placeCodeFromPath(pathname: string): string | null {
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
  return `${PREFIX}${encodeURIComponent(placeCode(id))}`;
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
