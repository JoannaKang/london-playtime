/**
 * 인스타 링크에 무엇이 딸려 오는지 봅니다 — 정찰용입니다.
 *
 * 아직 기능이 아닙니다. 링크 미리보기 카드를 지을지 말지가 딱 두 가지에
 * 달려 있는데, 둘 다 문서를 읽어서는 알 수 없어서 한 번 불러봐야 합니다.
 *
 *   1. 토큰 없이 되는가. 2026년 6월 15일부터 공개 게시물은 App Review도
 *      토큰도 없이 열렸다고 하는데, 실제로 우리 요청이 통과하는지는 별개입니다.
 *   2. 썸네일 주소가 언제 죽는가. 인스타 CDN 주소는 서명된 임시 주소라
 *      만료됩니다. 그래서 주소만 저장하면 몇 주 뒤 그림이 통째로 깨집니다.
 *      메신저의 링크 카드가 몇 년이 지나도 멀쩡한 건 그림을 복사해두기
 *      때문입니다. 우리도 복사해야 한다면 그건 서버 함수 하나가 더 는다는 뜻이라,
 *      짓기 전에 확인하는 편이 쌉니다.
 *
 * 그래서 이 함수는 판단하지 않고 **받은 것을 그대로 돌려줍니다.** 정찰의
 * 목적은 무엇이 오는지 보는 것이지 예쁘게 다듬는 것이 아닙니다.
 *
 * 인스타 주소만 받습니다. 익명 제출을 받는 서비스에서 "아무 주소나 서버가
 * 열어본다"는 길을 여는 순간, 우리 서버가 남의 심부름꾼이 됩니다. 지금은
 * 알아야 할 것이 인스타뿐이라 그만큼만 엽니다.
 */

const OEMBED = 'https://graph.facebook.com/v25.0/instagram_oembed';

/** 게시물·릴스가 사는 곳. 서브도메인은 받지 않습니다. */
const HOSTS = new Set(['instagram.com', 'www.instagram.com']);

export interface ProbeDeps {
  fetch: typeof globalThis.fetch;
  /** 실패 사유를 남깁니다. 관리자 화면에는 raw로 따로 갑니다. */
  log?: (detail: string) => void;
}

export interface ProbeResult {
  status: number;
  body: {
    message?: string;
    /** 우리가 읽어낸 것. 카드를 그린다면 이 값들로 그립니다. */
    found?: {
      title?: string;
      authorName?: string;
      thumbnailUrl?: string;
      width?: number;
      height?: number;
      /**
       * 썸네일 주소가 죽는 시각. 이게 찍히면 "복사해야 한다"가 확정입니다.
       * 안 찍히면 만료 표시가 없는 주소이니 더 살펴봐야 합니다.
       */
      expiresAt?: string;
    };
    /** 메타가 실제로 준 것. 정찰의 본체라 다듬지 않고 그대로 담습니다. */
    raw?: unknown;
  };
}

export async function probeInstagram(
  rawUrl: string | undefined,
  deps: ProbeDeps,
): Promise<ProbeResult> {
  const url = instagramUrl(rawUrl);
  if (!url) {
    return { status: 400, body: { message: '인스타그램 게시물 주소를 넣어주세요.' } };
  }

  let response: Response;
  try {
    // omitscript는 응답의 html에서 embed.js 태그를 뺍니다. 우리는 임베드를
    // 하지 않을 것이라 스크립트가 낄 자리를 아예 안 만듭니다.
    response = await deps.fetch(`${OEMBED}?url=${encodeURIComponent(url)}&omitscript=true`);
  } catch (error) {
    deps.log?.(String(error));
    return { status: 502, body: { message: '인스타그램에 닿지 못했어요.' } };
  }

  const raw: unknown = await readBody(response);

  if (!response.ok) {
    deps.log?.(`oEmbed ${response.status}`);
    // 거절 사유를 그대로 올립니다. 토큰을 요구하는지, 비공개 게시물인지가
    // 대개 이 문장에 그대로 적혀 있고, 그게 지금 알고 싶은 전부입니다.
    return { status: 200, body: { message: `인스타그램이 거절했어요 (${response.status})`, raw } };
  }

  return { status: 200, body: { found: read(raw), raw } };
}

/** 인스타 게시물 주소일 때만 돌려줍니다. 아니면 undefined. */
function instagramUrl(raw: string | undefined): string | undefined {
  if (!raw) return undefined;

  try {
    const url = new URL(raw.trim());
    // http(s)만 받습니다. javascript:나 file: 같은 것이 여기까지 오면 안 됩니다.
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return undefined;
    return HOSTS.has(url.hostname) ? url.toString() : undefined;
  } catch {
    return undefined;
  }
}

/** 응답을 믿지 않습니다. JSON이 아니면 글자 그대로 담습니다. */
async function readBody(response: Response): Promise<unknown> {
  const text = await response.text();
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return text;
  }
}

function read(raw: unknown): ProbeResult['body']['found'] {
  if (typeof raw !== 'object' || raw === null) return {};

  const body = raw as Record<string, unknown>;
  const thumbnailUrl = text(body.thumbnail_url);

  return {
    ...(text(body.title) ? { title: text(body.title) } : {}),
    ...(text(body.author_name) ? { authorName: text(body.author_name) } : {}),
    ...(thumbnailUrl ? { thumbnailUrl } : {}),
    ...(number(body.thumbnail_width) ? { width: number(body.thumbnail_width) } : {}),
    ...(number(body.thumbnail_height) ? { height: number(body.thumbnail_height) } : {}),
    ...(thumbnailUrl && expiryOf(thumbnailUrl) ? { expiresAt: expiryOf(thumbnailUrl) } : {}),
  };
}

/**
 * 썸네일 주소에 박힌 만료 시각.
 *
 * 인스타는 `oe` 파라미터에 유닉스 초를 **16진수로** 넣습니다. 10진수로 읽으면
 * 엉뚱한 해가 나오는데, 값이 그럴듯해서 틀린 줄도 모릅니다.
 */
function expiryOf(thumbnailUrl: string): string | undefined {
  try {
    const oe = new URL(thumbnailUrl).searchParams.get('oe');
    if (!oe || !/^[0-9a-f]+$/i.test(oe)) return undefined;

    const seconds = Number.parseInt(oe, 16);
    if (!Number.isSafeInteger(seconds) || seconds <= 0) return undefined;
    return new Date(seconds * 1000).toISOString();
  } catch {
    return undefined;
  }
}

function text(value: unknown): string | undefined {
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}

function number(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}
