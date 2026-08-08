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
 * 넘김(리다이렉트)을 몇 번까지 따라갈지.
 *
 * 짧은 주소와 http→https 정리 때문에 한두 번은 늘 있습니다. 그보다 길면
 * 정상적인 페이지가 아니거나 우리를 끌고 다니는 것입니다.
 */
const MAX_HOPS = 3;

/**
 * 우리 자신이나 내부망을 가리키는 주소.
 *
 * 이런 주소가 링크로 들어오면 서버가 자기 내부망을 대신 훑어주는 도구가
 * 됩니다. 우리 서버는 비밀 키를 들고 있고 클라우드 안에서 돕니다.
 *
 * ---- 표기는 URL이 먼저 펴줍니다 ----
 *
 * new URL()이 IPv4를 정규화합니다. 10진수(2130706433), 16진수(0x7f000001),
 * 8진수(0177.0.0.1), 짧은 꼴(127.1)이 전부 127.0.0.1이 된 뒤에 여기 옵니다.
 * 그래서 점 넷짜리 모양만 봐도 그 변형들이 함께 걸립니다. 직접 파싱하려
 * 들면 오히려 빠뜨립니다.
 *
 * ---- 남는 위험 ----
 *
 * 이름이 사설 주소로 풀리는 경우는 못 막습니다. 남의 도메인이 169.254를
 * 가리키게 해두면 우리는 그 이름만 보고 통과시킵니다. 막으려면 우리가
 * 직접 이름을 풀고 그 주소로 연결해야 하는데, 그 값을 치르기에는 이
 * 경로가 관리자 승인 뒤에만 도는 자리입니다.
 */
const PRIVATE_V4 =
  /^(0\.|10\.|127\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.)/;

/** ::1 · :: · ::ffff:(IPv4 사상) · fc00::/7 · fe80::/10. 공개 IPv6는 ::로 시작하지 않습니다. */
const PRIVATE_V6 = /^\[(::|f[cd]|fe[89ab])/i;

/** 이름으로 내부를 가리키는 것들. 끝의 점은 루트를 뜻할 뿐 같은 이름입니다. */
const LOCAL_NAME = /(^|\.)(localhost|local|internal|intranet|lan|home)$/;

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

    const host = url.hostname.replace(/\.+$/, '').toLowerCase();
    if (host.startsWith('[')) return !PRIVATE_V6.test(host);

    return !LOCAL_NAME.test(host) && !PRIVATE_V4.test(host);
  } catch {
    return false;
  }
}

/**
 * 넘김을 우리가 직접 따라갑니다.
 *
 * fetch에 맡기면 중간에 어디를 들렀는지 볼 수 없습니다. 그러면 첫 주소만
 * 검사하는 셈이 되고, **공개 주소 하나로 사설 주소를 여는 길이 그대로
 * 열립니다** -- 남의 서버가 302로 169.254.169.254를 가리키면 우리는 그
 * 페이지를 대신 열어줍니다. 검사를 한 걸음마다 다시 합니다.
 */
async function fetchSafely(raw: string, deps: ThumbDeps): Promise<Response | null> {
  let target = raw;

  for (let hop = 0; hop <= MAX_HOPS; hop += 1) {
    if (!safe(target)) return null;

    const response = await deps.fetch(target, {
      redirect: 'manual',
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });

    if (response.status < 300 || response.status >= 400) return response;

    const location = response.headers.get('location');
    if (!location) return response;

    try {
      // 상대 주소로 올 수 있습니다. 지금 주소를 기준으로 폅니다.
      target = new URL(location, target).toString();
    } catch {
      return null;
    }
  }

  deps.log?.('넘김이 너무 많음');
  return null;
}

/** 페이지의 앞부분만 읽습니다. meta 태그는 head에 있습니다. */
async function read(url: string, deps: ThumbDeps): Promise<string | null> {
  try {
    const response = await fetchSafely(url, deps);
    if (!response?.ok) {
      deps.log?.(`페이지 ${response?.status ?? '막힘'}`);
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
    const response = await fetchSafely(image, deps);
    if (!response) {
      deps.log?.('그림 막힘');
      return null;
    }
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
