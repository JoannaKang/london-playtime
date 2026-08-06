import { readMeta } from './_openGraph.js';

/**
 * 링크의 썸네일을 가져옵니다.
 *
 * 메신저가 링크를 붙여넣을 때 하는 그 일입니다. 페이지를 열어 og:image를
 * 읽고, 그 그림을 내려받습니다.
 *
 * ---- 왜 주소만 저장하면 안 되는가 ----
 *
 * 인스타 CDN 주소는 서명된 임시 주소입니다. oe 파라미터에 만료 시각이
 * 박혀 있고, 지나면 403이나 검은 그림이 됩니다. 주소만 저장하면 몇 주 뒤
 * 카드가 통째로 깨집니다. 메신저의 링크 카드가 오래 지나도 멀쩡한 건
 * 그림을 복사해두기 때문입니다.
 *
 * 유튜브는 사정이 다릅니다 -- 썸네일 주소에 쿼리가 아예 없어서 만료될
 * 것도 없습니다. 그래도 같은 길로 다룹니다. 복사해두면 어느 쪽이든
 * 안 깨지고, 호스트별 분기가 안 생깁니다.
 *
 * ---- 왜 승인할 때만 부르는가 ----
 *
 * 익명 제출을 받는 서비스에서 "사용자가 준 주소를 서버가 연다"는 길은
 * 조심해야 합니다. 우리 서버는 비밀 키를 들고 있고 내부망에서 돕니다.
 *
 * 승인 시점에는 관리자가 이미 그 링크를 눈으로 봤습니다. 아무 주소나
 * 자동으로 열리는 상황이 아예 안 생깁니다. 그 위에 아래 빗장들을 겹칩니다.
 */

/** 그림 하나에 이만큼이면 넉넉합니다. 릴스 썸네일은 대개 100KB 안팎입니다. */
const MAX_BYTES = 2_000_000;

/** 응답이 안 오면 승인 자체가 멈춥니다. 썸네일 하나 때문에 그러면 안 됩니다. */
const TIMEOUT_MS = 8_000;

/** 우리가 그릴 수 있는 것만 받습니다. */
const IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

/**
 * 우리 자신을 가리키는 주소.
 *
 * 사설 대역과 루프백입니다. 이런 주소가 링크로 들어오면 서버가 자기
 * 내부망을 대신 훑어주는 도구가 됩니다.
 */
const PRIVATE_HOST =
  /^(localhost$|127\.|10\.|192\.168\.|169\.254\.|::1$|\[?::1\]?$|172\.(1[6-9]|2\d|3[01])\.)/i;

export interface ThumbDeps {
  fetch: typeof globalThis.fetch;
  log?: (detail: string) => void;
}

export interface FetchedThumb {
  bytes: ArrayBuffer;
  contentType: string;
  /** 페이지 제목. 카드에 함께 씁니다. */
  title?: string;
}

/**
 * 못 가져오면 null입니다.
 *
 * 실패를 던지지 않습니다. 썸네일은 있으면 좋은 것이지 승인의 조건이
 * 아닙니다. 여기서 던지면 그림 하나 때문에 정정 승인 전체가 멈춥니다.
 */
export async function fetchThumb(url: string, deps: ThumbDeps): Promise<FetchedThumb | null> {
  if (!safe(url)) return null;

  const html = await read(url, deps);
  if (!html) return null;

  const image = readMeta(html, 'og:image');
  if (!image || !safe(image)) return null;

  const downloaded = await download(image, deps);
  if (!downloaded) return null;

  const title = readMeta(html, 'og:title');
  return { ...downloaded, ...(title ? { title } : {}) };
}

/** http(s)이고 우리 내부를 가리키지 않는 주소인가. */
function safe(raw: string): boolean {
  try {
    const url = new URL(raw);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return false;
    return !PRIVATE_HOST.test(url.hostname);
  } catch {
    return false;
  }
}

/** 페이지의 앞부분만 읽습니다. meta 태그는 head에 있습니다. */
async function read(url: string, deps: ThumbDeps): Promise<string | null> {
  try {
    const response = await deps.fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!response.ok) {
      deps.log?.(`페이지 ${response.status}`);
      return null;
    }
    return (await response.text()).slice(0, 200_000);
  } catch (error) {
    deps.log?.(`페이지 ${String(error)}`);
    return null;
  }
}

async function download(image: string, deps: ThumbDeps): Promise<Omit<FetchedThumb, 'title'> | null> {
  try {
    const response = await deps.fetch(image, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!response.ok) {
      deps.log?.(`그림 ${response.status}`);
      return null;
    }

    // 세미콜론 뒤에 charset이 붙어 옵니다. 앞부분만 봅니다.
    const contentType = (response.headers.get('content-type') ?? '').split(';')[0].trim();
    if (!IMAGE_TYPES.has(contentType)) {
      deps.log?.(`그림이 아님: ${contentType}`);
      return null;
    }

    const bytes = await response.arrayBuffer();
    // 헤더를 믿지 않고 실제로 받은 크기를 봅니다. Content-Length는 없을 수도
    // 있고 거짓일 수도 있습니다.
    if (bytes.byteLength > MAX_BYTES) {
      deps.log?.(`그림이 너무 큼: ${bytes.byteLength}`);
      return null;
    }

    return { bytes, contentType };
  } catch (error) {
    deps.log?.(`그림 ${String(error)}`);
    return null;
  }
}
