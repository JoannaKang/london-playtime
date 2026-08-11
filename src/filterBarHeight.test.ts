import { readFileSync } from 'node:fs';

/**
 * 지도 아래 띠의 높이는 **한 규칙 안에서** 조립돼야 합니다.
 *
 * ---- 무엇이 틀렸었나 ----
 *
 * 커스텀 속성의 var()는 쓰는 자리가 아니라 **선언된 자리**에서 풀립니다.
 * --filter-bar-h와 --attr-row-h를 둘 다 :root에 두면, --attr-row-h가 0px인
 * 채로 --filter-bar-h가 이미 문자열로 굳습니다. 그 뒤에 자식이 --attr-row-h를
 * 바꿔도 바 높이는 그대로라, 속성 줄이 떠 있는데 등록 버튼은 안 올라가서
 * 칩 위에 32px 겹칩니다.
 *
 * ---- 왜 검사로 만드나 ----
 *
 * **jsdom에는 레이아웃이 없어서 단위 테스트로는 절대 안 걸립니다.**
 * 스크린샷으로는 보이지만, 그건 이 관계를 아는 사람이 그 그림을 찍기로
 * 정해둔 동안만 지켜집니다. 값이 맞는지가 아니라 **선언 자리가 맞는지**를
 * 여기서 봅니다 -- 나중에 누가 토큰을 정리하겠다고 :root로 도로 옮기는
 * 것이 가장 그럴듯한 되돌림이라서요.
 *
 * safeArea.test.ts·inputZoom.test.ts와 같은 방식입니다.
 */

const CSS = readFileSync('src/index.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

/** 최상위 규칙 하나의 본문. 주석은 위에서 이미 걷어냈습니다. */
function blockOf(selector: string): string {
  const start = CSS.indexOf(`${selector} {`);
  expect(start, `${selector} 규칙이 없습니다`).toBeGreaterThanOrEqual(0);

  return CSS.slice(start, CSS.indexOf('\n}', start));
}

describe('필터 바 높이', () => {
  it('바 높이와 속성 줄 높이를 같은 규칙에서 선언한다', () => {
    const app = blockOf('.app');

    expect(app).toContain('--attr-row-h:');
    expect(app).toContain('--filter-bar-h:');
  });

  it('바 높이를 :root에 두지 않는다', () => {
    // 여기 있으면 자식이 --attr-row-h를 바꿔도 안 따라옵니다.
    expect(blockOf(':root')).not.toContain('--filter-bar-h:');
  });

  it('바 높이가 속성 줄 높이를 실제로 더한다', () => {
    // 선언 자리만 맞고 안 더하면 아무것도 안 고친 것입니다.
    expect(blockOf('.app')).toMatch(/--filter-bar-h:[^;]*var\(--attr-row-h\)/);
  });

  it('속성 줄이 떠 있을 때만 자리를 잡는다', () => {
    /*
     * 그 줄을 그릴지는 AttributeFilterBar가 혼자 정합니다(칩이 없거나 전부
     * 0건이면 안 그립니다). 같은 판단을 화면 코드가 한 번 더 하게 두면
     * 언젠가 둘이 어긋나고, 증상은 등록 버튼이 칩 위에 겹치는 것입니다.
     */
    expect(CSS).toContain('.app:has(.attribute-filter)');
  });

  it('등록 버튼이 바 높이를 따라 올라간다', () => {
    // 숫자를 따로 더하면 띠가 두꺼워지는 날 조용히 어긋납니다.
    const submitButton = readFileSync('src/submit/SubmitButton.css', 'utf8');

    expect(submitButton).toContain('var(--filter-bar-h)');
  });
});
