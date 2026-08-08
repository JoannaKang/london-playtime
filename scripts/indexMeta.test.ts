import { existsSync, readFileSync } from 'node:fs';

/**
 * 메신저가 읽는 카드 태그를 지킵니다.
 *
 * index.html에는 타입도 테스트도 안 닿습니다. 한 글자를 지워도 배포는
 * 그냥 되고, 화면도 멀쩡합니다. 깨진 것은 **남의 채팅방에서만** 보이고,
 * 그 사람은 우리한테 말해주지 않습니다.
 *
 * 게다가 카카오톡은 한번 읽은 카드를 오래 기억합니다. 잘못 나간 상태로
 * 공유되면 고쳐도 한동안 옛 카드가 계속 뜹니다. 나가기 전에 봅니다.
 */

// 저장소 뿌리에서 돕니다. vercelHeaders.test.ts와 같은 방식입니다.
const html = readFileSync('index.html', 'utf8');

/** property=든 name=든, 앞뒤 순서가 어떻든 찾습니다. */
function meta(key: string): string | null {
  const tag = html.match(new RegExp(`<meta[^>]*["']${key}["'][^>]*>`, 's'));
  return tag ? (tag[0].match(/content=\s*["']([^"']*)["']/s)?.[1] ?? null) : null;
}

/** PNG 머리에 적힌 실제 크기. 12~15가 IHDR이고 그다음이 폭과 높이입니다. */
function pngSize(path: string): { width: number; height: number } {
  const bytes = readFileSync(path);
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
}

describe('링크 미리보기 태그', () => {
  it.each(['og:type', 'og:site_name', 'og:locale', 'og:title', 'og:description'])(
    '%s가 채워져 있다',
    (key) => {
      expect(meta(key)).toBeTruthy();
    },
  );

  it('제목이 문서의 것과 같다', () => {
    // 카드에 적히는 이름과 브라우저 탭에 적히는 이름이 다르면 다른 사이트로 읽힙니다.
    expect(meta('og:title')).toBe(html.match(/<title>([^<]*)<\/title>/)?.[1]);
  });

  it('카드 설명이 한 줄에 들어간다', () => {
    /*
     * 카드는 폭 300px 언저리로 줄어듭니다. 거기서 한 줄을 넘기면 어중간한
     * 데서 접히고, 접힌 문장은 읽히지 않습니다.
     *
     * 검색 결과에 쓰이는 description은 길어도 됩니다. 그래서 둘은 일부러
     * 다르고, 이 한도는 카드 쪽에만 겁니다.
     *
     * 24자는 폭 300px에 그려보고 잰 값입니다. 문구를 늘려야 하면 이 숫자를
     * 올리지 말고 **먼저 그려보세요** -- 통과시키려고 올리는 순간, 접히는
     * 것을 막자고 둔 테스트가 접히는 것을 허락하는 테스트가 됩니다.
     */
    expect(meta('og:description')?.length).toBeLessThanOrEqual(24);
  });

  it('그림 주소가 절대 경로다', () => {
    /*
     * `/og.png`로 두면 어떤 메신저는 채워 읽고 어떤 메신저는 못 찾습니다.
     * 내 폰에서 한 번 확인하고 넘어가면 안 뜨는 쪽을 영영 못 봅니다.
     */
    expect(meta('og:image')).toMatch(/^https:\/\//);
    expect(meta('og:url')).toMatch(/^https:\/\//);
  });

  it('그림이 실제로 있다', () => {
    // 파일 이름을 고치고 태그를 안 고치면 카드 자리가 통째로 빕니다.
    const name = new URL(meta('og:image') ?? '').pathname;
    expect(existsSync(`public${name}`)).toBe(true);
  });

  it('적어둔 크기가 그림의 실제 크기와 같다', () => {
    /*
     * 메신저는 이 숫자를 믿고 카드 자리를 먼저 잡습니다. 그림을 다시
     * 만들면서 크기를 바꾸면 여기가 남고, 카드가 어긋나게 그려집니다.
     */
    const size = pngSize(`public${new URL(meta('og:image') ?? '').pathname}`);

    expect(Number(meta('og:image:width'))).toBe(size.width);
    expect(Number(meta('og:image:height'))).toBe(size.height);
  });

  it('큰 카드로 뜬다', () => {
    // 없으면 엑스와 몇몇 앱에서 글자 옆의 작은 네모가 됩니다.
    expect(meta('twitter:card')).toBe('summary_large_image');
  });
});
