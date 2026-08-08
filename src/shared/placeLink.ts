/**
 * 장소에 딸리는 링크 하나.
 *
 * 부모가 아이와 갈 곳을 찾는 경로가 대개 인스타 릴스입니다. 지금까지는
 * 그걸 넣을 자리가 없어서, 릴스 주소를 추천 이유에 붙이면 링크 금지 규칙에
 * 걸려 거절당했습니다. 그 규칙은 광고를 막는 장치라 옳은데, 갈 곳을 안
 * 알려줘서 정보가 통째로 사라졌습니다.
 *
 * 위는 막힌 문제이고, **하려는 것은 인스타에 흩어진 육아 정보를 지도 한 곳에
 * 모으는 것**입니다. 링크는 글로 다 담기지 않는 그 공간의 정보를 보태는
 * 자리입니다 — 붐비는 정도, 자리 간격, 아이가 실제로 노는 모습처럼 속성
 * 몇 칸으로는 안 되는 것들이요.
 *
 * 반대 방향이 아닙니다. 링크를 단서로 장소를 거꾸로 찾아가는 길이 아니고,
 * 그렇게 읽어 "릴스 주소로 장소 검색"을 제안한 적이 있습니다(세션 D).
 * 막힌 문제만 적혀 있고 하려는 것이 안 적혀 있으면 그렇게 읽힙니다.
 *
 * 베이비 클래스와 도서관은 사정이 또 다릅니다. 요일·시간·연령·예약 방식이
 * 제각각이고 자주 바뀌어서 폼으로 받는 것이 사실상 불가능합니다. 공식
 * 페이지 주소 하나가 그 전부를 대신합니다.
 *
 * 칸은 하나입니다. 답이 하나인 질문에 빈 상자를 둘 줄 이유가 없고, 어느
 * 쪽인지는 **호스트가 확실하게 알려줍니다.** 의도를 추측하는 것이 아니라
 * 사실을 읽는 것이라 오판이 없습니다.
 */

/** 영상이 사는 곳. 여기서 온 링크는 시트에서 카드로 그립니다. */
const VIDEO_HOSTS = new Set([
  'instagram.com',
  'www.instagram.com',
  'tiktok.com',
  'www.tiktok.com',
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'youtu.be',
]);

/**
 * 저장 전에 떼어내는 꼬리표.
 *
 * 인스타가 붙이는 igsh는 누가 어디서 공유했는지를 담습니다. 우리 지도에
 * 남길 이유가 없고, 남기면 그 주소를 여는 모든 사람에게 따라갑니다.
 */
const TRACKING = /^(igsh|igshid|fbclid|si)$|^utm_/i;

/** validateDraft와 맞춰 둡니다. 폼이 통과시킨 값을 서버가 거절하면 안 됩니다. */
export const MAX_LINK = 500;

export type LinkKind = 'video' | 'page';

export interface PlaceLink {
  url: string;
  /**
   * 묻지 않고 호스트에서 정합니다. 사용자에게 "이거 영상인가요?"를 물으면
   * 답이 뻔한 질문을 하나 더 세우는 것입니다.
   */
  kind: LinkKind;
  /**
   * 우리 버킷에 복사해둔 썸네일의 경로.
   *
   * 원본 주소를 그대로 쓰지 않는 이유는 그것이 서명된 임시 주소이기
   * 때문입니다. 인스타 CDN 주소는 만료되고, 그러면 몇 주 뒤 그림이 통째로
   * 깨집니다. 메신저의 링크 카드가 오래 지나도 멀쩡한 건 그림을 복사해두기
   * 때문입니다.
   *
   * 승인할 때 서버가 채웁니다. 없으면 글자만으로 그립니다.
   */
  thumbPath?: string;
  /** 링크가 가리키는 글의 제목. 페이지에서 읽어 옵니다. */
  title?: string;
}

export type LinkProblem = 'scheme' | 'long' | 'malformed';

/**
 * 스킴이 없으면 https를 붙입니다. 사람이 적은 값을 받는 자리에서만 쓰세요.
 *
 * `whatmothermade.co.uk`처럼 도메인만 붙여넣는 것은 실수가 아니라 기본값에
 * 가깝습니다. 주소창도 메신저도 그렇게 받아주고, 사람들은 `https://`를
 * 주소의 일부로 여기지 않습니다. 실제로 한 사용자가 이것 때문에 등록을
 * 끝내지 못했습니다.
 *
 * 이미 스킴이 있으면 손대지 않습니다. `javascript:`에 https를 덧붙이면
 * 그것이 무엇이었는지 감춰지고, checkLink가 스킴으로 거르는 자리가
 * 사라집니다. 걸러야 할 것은 걸러지도록 그대로 넘깁니다.
 *
 * 저장된 값에는 쓰지 마세요. 읽는 쪽은 이미 다듬어진 값만 받아야 하고,
 * 거기서 관대해지면 그리는 자리에 스킴 없는 주소가 들어갑니다.
 */
export function withScheme(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed === '') return trimmed;

  // RFC의 스킴 모양입니다. 이 꼴이 앞에 있으면 사용자가 스킴을 적은 것입니다.
  return /^[a-z][a-z0-9+.-]*:/i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

/**
 * 걸리는 것이 있으면 무엇에 걸렸는지, 없으면 null.
 *
 * 호스트 허용목록은 만들지 않습니다. 카운슬 사이트, Eventbrite, 클래스
 * 자체 홈페이지, 왓츠앱 초대가 전부 정당한 링크입니다. 목록을 만들면
 * 그 목록에 없는 진짜 정보가 막히고, 정작 스팸은 목록 안의 주소로 옵니다.
 * 광고는 관리자 승인이 거릅니다.
 */
export function checkLink(raw: string): LinkProblem | null {
  if (raw.length > MAX_LINK) return 'long';

  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return 'malformed';
  }

  // javascript:와 data:가 여기까지 오면 안 됩니다. 시트가 그리는 a 태그에
  // 그대로 들어가면 누르는 사람의 브라우저에서 실행됩니다.
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return 'scheme';
  if (!url.hostname) return 'malformed';

  return null;
}

/** 호스트가 정합니다. 모르는 곳은 전부 페이지입니다. */
export function linkKind(raw: string): LinkKind {
  try {
    return VIDEO_HOSTS.has(new URL(raw).hostname) ? 'video' : 'page';
  } catch {
    return 'page';
  }
}

/**
 * 저장할 모양으로 다듬습니다. 통과하지 못하면 null.
 *
 * 다듬은 값을 돌려주는 이유는 검사한 값과 저장하는 값이 같아야 하기
 * 때문입니다. 부르는 쪽에서 따로 손질하면 그 사이에서 어긋납니다.
 */
export function readLink(raw: string): PlaceLink | null {
  // 사람이 적은 값이 들어오는 자리입니다. 스킴은 여기서 채웁니다.
  const trimmed = withScheme(raw);
  if (trimmed === '' || checkLink(trimmed)) return null;

  const url = new URL(trimmed);
  for (const key of [...url.searchParams.keys()]) {
    if (TRACKING.test(key)) url.searchParams.delete(key);
  }
  // 물음표만 남으면 지웁니다. 꼬리표를 뗀 흔적이 주소에 남을 이유가 없습니다.
  if ([...url.searchParams.keys()].length === 0) url.search = '';

  return { url: url.toString(), kind: linkKind(trimmed) };
}
