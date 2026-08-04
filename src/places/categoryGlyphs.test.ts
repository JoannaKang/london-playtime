import { readFileSync } from 'node:fs';
import { INITIAL_CATEGORIES } from '../shared/taxonomy';
import { CATEGORY_GLYPHS, GLYPH_FALLBACK, glyphPath } from './categoryGlyphs';

/**
 * 카테고리를 늘릴 때 그림과 색을 함께 챙겼는지 봅니다.
 *
 * 둘 다 없어도 화면은 안 깨집니다 — 모르는 iconKey는 점으로, 없는 색
 * 토큰은 회색으로 내려앉습니다. 그래서 빠뜨려도 아무도 실패하지 않고,
 * 지도에 회색 점 카테고리가 하나 늘어난 채로 오래갑니다. 그 조용함을
 * 여기서 깹니다.
 */
describe('카테고리 그림과 색', () => {
  it('시드 카테고리마다 그림이 있다', () => {
    for (const category of INITIAL_CATEGORIES) {
      expect(glyphPath(category.iconKey), `${category.slug}에 그림이 없습니다`).not.toBe(
        GLYPH_FALLBACK,
      );
    }
  });

  it('모르는 그림은 점으로 내려앉는다', () => {
    // 카테고리는 운영 중에 늘어납니다. 화면이 모르는 값이 DB에 먼저
    // 들어와도 지도에서 사라지면 안 됩니다.
    expect(glyphPath('아직-없는-그림')).toBe(GLYPH_FALLBACK);
    expect(glyphPath(undefined)).toBe(GLYPH_FALLBACK);
  });

  it('그림은 선이 아니라 채우기로만 그린다', () => {
    // 선으로 그리면 핀 크기로 줄일 때 굵기까지 줄어 뭉개집니다.
    for (const [key, path] of Object.entries(CATEGORY_GLYPHS)) {
      expect(path, `${key}가 비어 있습니다`).toMatch(/^M/);
    }
  });

  it('시드 카테고리마다 색 토큰이 정의돼 있다', () => {
    // import.meta.url이 jsdom에서는 file: 이 아니라 경로로 읽습니다.
    const css = readFileSync('src/index.css', 'utf8');

    for (const category of INITIAL_CATEGORIES) {
      // 핀은 solid, 칩은 tint 위의 ink를 씁니다. 셋 중 하나만 빠져도
      // 그 카테고리만 다른 카테고리와 다르게 보입니다.
      for (const part of ['tint', 'solid', 'ink']) {
        expect(css, `--${category.colorToken}-${part}가 없습니다`).toContain(
          `--${category.colorToken}-${part}:`,
        );
      }
    }
  });
});
