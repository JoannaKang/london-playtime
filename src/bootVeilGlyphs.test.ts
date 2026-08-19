import { readFileSync } from 'node:fs';
import { CATEGORY_GLYPHS } from './places/categoryGlyphs';

/**
 * 가림막의 핀 머리가 지도 위 핀과 같은 그림이어야 합니다.
 *
 * 그림이 두 곳에 살게 됐습니다 -- `index.html`에 글자로 박힌 path와
 * `categoryGlyphs.ts`의 값. **어긋나도 아무 화면이 안 깨집니다.** 로딩
 * 중에 본 그림과 지도에 찍힌 그림이 미묘하게 다를 뿐이고, 그건 둘을
 * 나란히 놓고 보지 않으면 아무도 모릅니다.
 *
 * 그러면 왜 옮겨 적었나. 가림막은 리액트 밖이라 import를 할 수가 없습니다.
 * 번들을 받기 전에 떠야 하는 것이 이 그림의 존재 이유라서요.
 *
 * `themeColor.test.ts`가 theme-color와 --surface-map을 묶어둔 것과 같은
 * 방식입니다. 한쪽만 고치기 쉬운 자리는 테스트로 묶습니다.
 */

const html = readFileSync('index.html', 'utf8');
const css = readFileSync('src/index.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

/** 가림막 안의 핀 머리들. 그린 순서 그대로입니다. */
const heads = [...html.matchAll(/<svg class="veil__glyph"[\s\S]*?<\/svg>/g)].map(([svg]) => ({
  path: /<path d="([^"]+)"/.exec(svg)?.[1] ?? null,
  tint: /--category-([a-z]+)-tint,\s*(#[0-9a-f]{6})/i.exec(svg),
  ink: /--category-([a-z]+)-ink,\s*(#[0-9a-f]{6})/i.exec(svg),
}));

/** :root에 선언된 색 토큰의 값. */
const token = (name: string) =>
  new RegExp(`--${name}:\\s*(#[0-9a-f]{3,8})\\s*;`, 'i').exec(css)?.[1].toLowerCase() ?? null;

/** 가림막이 쓰는 넷과 그 그림. */
const EXPECTED = [
  ['restaurant', 'utensils'],
  ['museum', 'building-columns'],
  ['park', 'tree'],
  ['cafe', 'cup'],
];

describe('가림막의 핀 머리', () => {
  it('넷을 그린다', () => {
    /*
     * 여덟을 다 돌리면 한 바퀴가 6.4초라 아무도 끝을 못 봅니다.
     * 늘리려면 주기부터 다시 정해야 합니다.
     */
    expect(heads).toHaveLength(4);
  });

  it('지도 위 핀과 같은 그림이다', () => {
    // 정규식이 빗나가 null끼리 비교하는 것을 막습니다.
    expect(heads.every((head) => head.path)).toBe(true);

    expect(heads.map((head) => head.path)).toEqual(
      EXPECTED.map(([, glyph]) => CATEGORY_GLYPHS[glyph]),
    );
  });

  it('작은 크기에서 서로 구별되는 것만 쓴다', () => {
    /*
     * bag과 book은 뺐습니다. categoryGlyphs.ts가 적어둔 대로 13px에서
     * tree와 상관 0.87 -- 사실상 같은 그림입니다.
     */
    expect(EXPECTED.map(([, glyph]) => glyph)).not.toContain('bag');
    expect(EXPECTED.map(([, glyph]) => glyph)).not.toContain('book');
  });

  it('색 폴백이 토큰과 같은 값이다', () => {
    /*
     * 폴백이 필요한 이유는 개발에서는 번들이 CSS를 주입할 때까지 토큰이
     * 없기 때문입니다. 그래서 어긋나면 **개발에서만** 다른 색이 뜹니다 --
     * 배포된 화면은 멀쩡하니 아무도 안 고칩니다.
     */
    for (const [index, [category]] of EXPECTED.entries()) {
      const head = heads[index];

      expect(head.tint?.[1]).toBe(category);
      expect(head.tint?.[2].toLowerCase()).toBe(token(`category-${category}-tint`));
      expect(head.ink?.[1]).toBe(category);
      expect(head.ink?.[2].toLowerCase()).toBe(token(`category-${category}-ink`));
    }
  });

  it('토큰을 실제로 찾아냈다', () => {
    // 정규식이 빗나가면 위에서 null끼리 비교하고 조용히 통과합니다.
    expect(token('category-park-tint')).toMatch(/^#[0-9a-f]{6}$/);
  });
});
