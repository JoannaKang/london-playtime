/**
 * 페이지의 Open Graph 태그를 읽습니다.
 *
 * 메신저의 링크 카드가 원래부터 하던 일입니다. 메타가 oEmbed에서
 * thumbnail_url을 없애면서 "게시물의 HTML 메타데이터를 직접 읽어 알아서
 * 만들라"고 가리킨 길이기도 합니다.
 *
 * 호스트를 가리지 않습니다. 인스타든 유튜브든 카운슬 사이트든 같은
 * 규칙입니다. 정찰과 실제 수집이 이 파일을 함께 씁니다 -- 두 벌로 두면
 * 정찰에서 보인 것과 실제로 담기는 것이 언젠가 달라집니다.
 */

/**
 * head에서 og 값 하나를 뽑습니다.
 *
 * property가 먼저 오는 형태와 content가 먼저 오는 형태를 둘 다 봅니다.
 * 어느 쪽인지 가정하면 그 가정 하나로 아무것도 못 읽습니다.
 */
export function readMeta(html: string, key: string): string | undefined {
  const escaped = key.replace(':', '\\:');
  const patterns = [
    new RegExp(`<meta[^>]+(?:property|name)=["']${escaped}["'][^>]+content=["']([^"']*)["']`, 'i'),
    new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]+(?:property|name)=["']${escaped}["']`, 'i'),
  ];

  for (const pattern of patterns) {
    const found = pattern.exec(html);
    if (found?.[1]) return decode(found[1]);
  }
  return undefined;
}

/**
 * meta의 content는 실체 참조로 인코딩돼 옵니다.
 *
 * 인스타는 한글을 통째로 숫자 참조로 보냅니다 — "국민"이 &#xad6d;&#xbbfc;로
 * 옵니다. 이름 있는 것만 풀면 한국어 제목이 통째로 못 읽는 글자가 됩니다.
 * 실제로 그렇게 배포됐습니다.
 *
 * &amp;를 맨 마지막에 푸는 것이 중요합니다. 먼저 풀면 &amp;lt;가 &lt;가
 * 되고 그것이 다시 <로 풀려서, 원문에 없던 태그가 생깁니다.
 */
function decode(value: string): string {
  return value
    .replace(/&#x([0-9a-f]+);/gi, (whole, hex: string) => character(Number.parseInt(hex, 16), whole))
    .replace(/&#(\d+);/g, (whole, digits: string) => character(Number.parseInt(digits, 10), whole))
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

/** 코드포인트 하나. 범위를 벗어나면 원문을 그대로 둡니다 — 지어내지 않습니다. */
function character(code: number, whole: string): string {
  if (!Number.isSafeInteger(code) || code < 0 || code > 0x10ffff) return whole;
  try {
    return String.fromCodePoint(code);
  } catch {
    return whole;
  }
}
