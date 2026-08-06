import { existsSync, readFileSync } from 'node:fs';

/**
 * 브라우저 껍데기 색과 페이지 바탕색이 같아야 합니다.
 *
 * 아이폰 사파리는 상태 표시줄 뒤와 아래 주소창 둘레를 자기가 칠합니다.
 * 그 색을 theme-color에서 가져오고, 없으면 페이지 배경에서 짐작합니다.
 * 둘이 어긋나면 지도 위아래에 다른 색 띠가 깔리고, 화면이 잘린 것처럼
 * 보입니다. 실제로 그랬습니다 — body가 --surface-sunken(#f5f2f7)이라
 * 지도 바탕(#f8f8f8)과 명도 3포인트에 색상까지 어긋난 띠가 생겼습니다.
 *
 * 한쪽만 고치기 쉬운 자리라서 테스트로 묶어둡니다. 색을 바꾸는 사람은
 * index.css만 보거나 index.html만 보지, 둘을 같이 보지 않습니다.
 *
 * ---- 왜 파일을 읽어서 보는가 ----
 *
 * jsdom은 import한 CSS를 적용하지 않아서 계산된 배경색이 늘 기본값으로
 * 나오고, index.html은 아예 테스트에 실리지 않습니다. 규칙이 적힌 자리를
 * 그대로 읽는 편이 정직합니다. inputZoom.test.ts와 같은 방식입니다.
 */

/** :root에 선언된 색 토큰의 값. 못 찾으면 null입니다. */
function token(name: string): string | null {
  const css = readFileSync('src/index.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  return new RegExp(`--${name}:\\s*(#[0-9a-f]{3,8})\\s*;`, 'i').exec(css)?.[1].toLowerCase() ?? null;
}

describe('브라우저 껍데기 색', () => {
  const html = readFileSync('index.html', 'utf8');

  it('theme-color를 선언한다', () => {
    // 없으면 사파리가 페이지 배경에서 짐작하는데, 무엇을 짐작할지는
    // 우리가 정하지 못합니다.
    expect(html).toMatch(/<meta\s+name="theme-color"/);
  });

  it('theme-color가 --surface-map과 같은 값이다', () => {
    const declared = /<meta\s+name="theme-color"\s+content="(#[0-9a-f]{3,8})"/i
      .exec(html)?.[1]
      .toLowerCase();

    /*
     * 실패하면 한쪽만 바뀐 것입니다. 둘 다 같은 값으로 맞추세요 —
     * 기준은 구글 지도의 땅 색입니다.
     */
    expect(declared).toBe(token('surface-map'));
  });

  it('body 바탕도 같은 토큰을 쓴다', () => {
    const css = readFileSync('src/index.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    /*
     * body는 규칙 두 개에 걸쳐 있습니다 — html과 묶여 높이를 받는 것 하나,
     * 혼자 색과 서체를 받는 것 하나. 첫 규칙만 보면 배경이 없다고 나오므로
     * 선택자에 body가 들어간 규칙을 전부 모아서 봅니다.
     */
    const body = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
      .filter((rule) => rule[1].split(',').some((one) => one.trim() === 'body'))
      .map((rule) => rule[2])
      .join('\n');

    // theme-color만 맞춰두면 사파리가 짐작하는 쪽으로 돌아가는 브라우저에서
    // 다시 어긋납니다.
    expect(body).toMatch(/background:\s*var\(--surface-map\)/);
  });

  it('토큰을 실제로 찾아냈다', () => {
    // 정규식이 빗나가면 위에서 null끼리 비교하고 조용히 통과합니다.
    expect(token('surface-map')).toMatch(/^#[0-9a-f]{6}$/);
  });
});

/**
 * 지도 위 끝을 껍데기 쪽으로 흐리는 덮개.
 *
 * 띠와 지도가 같은 색이어도 지도가 단색이 아니라서, 공원이나 강이 위 끝에
 * 닿으면 거기서 선이 생깁니다. 이 덮개가 그 선을 없앱니다.
 */
describe('지도 위 끝 흐림', () => {
  const css = readFileSync('src/index.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const rule = /\.app::before\s*\{([^{}]*)\}/.exec(css)?.[1] ?? '';

  it('띠와 같은 색에서 시작한다', () => {
    // 다른 색이면 흐리는 것이 아니라 다른 띠를 하나 더 그리는 것이 됩니다.
    expect(rule).toMatch(/linear-gradient\(\s*to bottom,\s*var\(--surface-map\),\s*transparent\s*\)/);
  });

  it('손가락을 받지 않는다', () => {
    /*
     * 이걸 빼면 지도 위 끝에서 드래그가 안 먹습니다. 보이지 않는 덮개라
     * 왜 안 되는지 아무도 모르고, 지도가 가끔 안 움직인다고만 느낍니다.
     */
    expect(rule).toMatch(/pointer-events:\s*none/);
  });
});

/**
 * 홈 화면에 저장했을 때의 색과 그림.
 *
 * 여기서는 사파리 껍데기가 아예 없어서 띠 문제가 생기지 않습니다. 대신
 * 앱이 뜨는 동안 background_color가 화면을 채우므로, 그 값이 지도와 다르면
 * 열 때마다 다른 색이 번쩍입니다. 위와 같은 값을 지켜야 하는 이유입니다.
 */
describe('홈 화면 앱', () => {
  const manifest = JSON.parse(readFileSync('public/manifest.webmanifest', 'utf8'));
  const html = readFileSync('index.html', 'utf8');

  it('매니페스트를 잇는다', () => {
    // 안 이으면 파일만 있고 아무도 안 읽습니다.
    expect(html).toContain('rel="manifest"');
  });

  it('뜨는 동안의 색이 지도와 같다', () => {
    expect(manifest.background_color).toBe(token('surface-map'));
    expect(manifest.theme_color).toBe(token('surface-map'));
  });

  it('전체 화면으로 연다', () => {
    // 이게 browser면 홈 화면에서 열어도 주소창이 그대로 따라옵니다.
    expect(manifest.display).toBe('standalone');
  });

  it('가리키는 그림이 실제로 있다', () => {
    const targets = [
      ...manifest.icons.map((icon: { src: string }) => icon.src),
      // 아이폰은 매니페스트가 아니라 이쪽을 봅니다.
      /rel="apple-touch-icon"\s+href="([^"]+)"/.exec(html)?.[1],
    ];

    for (const target of targets) {
      expect(target).toBeTruthy();
      // 없으면 홈 화면에 저장할 때 아이콘 자리가 빈 채로 남습니다.
      expect(existsSync(`public${target}`)).toBe(true);
    }
  });
});
