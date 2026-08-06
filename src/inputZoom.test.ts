import { readFileSync } from 'node:fs';
import { globSync } from 'node:fs';

/**
 * 글자를 적어 넣는 칸은 전부 16px 이상이어야 합니다.
 *
 * iOS 사파리는 글자가 16px보다 작은 입력 칸을 누르면 화면을 확대합니다.
 * 사용자가 요청한 적 없는데 확대되고, 칸에서 빠져나와도 그대로 남습니다.
 * 그 순간 폼 전체가 화면 밖으로 넘쳐서 보내기 버튼이 사라지고, 손으로
 * 축소해야 돌아옵니다.
 *
 * ---- 왜 CSS 파일을 읽어서 보는가 ----
 *
 * 화면을 그려놓고 확인할 수 없습니다. jsdom은 import한 CSS를 적용하지
 * 않아서 계산된 글자 크기가 늘 기본값으로 나옵니다. 그리고 이건 실제로
 * 확대되는지를 보는 것이 아니라 "우리가 정한 규칙을 지켰는지"를 보는
 * 것이라, 규칙이 적힌 자리를 그대로 읽는 편이 정직합니다.
 *
 * 폐업 신고 폼에 --text-body(15px)를 썼다가 실제로 겪었습니다. 다른 칸들은
 * 전부 --text-input을 쓰고 있었는데 새 폼 하나가 그 규칙을 몰랐습니다.
 */

/** 사람이 글자를 적어 넣는 칸으로 보이는 선택자. */
const FIELD = /(__field|__input)\b/;

/** 이 값들만 16px 이상입니다. 나머지 토큰은 전부 그보다 작습니다. */
const ALLOWED = /font-size:\s*(var\(--text-input\)|1rem|16px|var\(--text-lg\)|var\(--text-title\))/;

interface Rule {
  file: string;
  selector: string;
  body: string;
}

/** 아주 거친 파서입니다. 중첩 없는 평평한 CSS라 이걸로 충분합니다. */
function rulesOf(file: string): Rule[] {
  // 주석을 먼저 걷어냅니다. 주석 안의 예시 코드가 규칙으로 잡히면 안 됩니다.
  const css = readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

  return [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((match) => ({
    file,
    selector: match[1].trim(),
    body: match[2],
  }));
}

describe('입력 칸 글자 크기', () => {
  const files = globSync('src/**/*.css');

  it('CSS 파일을 실제로 찾아본다', () => {
    // 글롭이 빗나가면 아래 테스트가 0개를 훑고 조용히 통과합니다.
    expect(files.length).toBeGreaterThan(5);
  });

  it('글자를 적어 넣는 칸은 전부 16px 이상이다', () => {
    const tooSmall = files
      .flatMap(rulesOf)
      .filter((rule) => FIELD.test(rule.selector))
      .filter((rule) => /font-size:/.test(rule.body))
      .filter((rule) => !ALLOWED.test(rule.body))
      .map((rule) => `${rule.file} — ${rule.selector}`);

    /*
     * 실패하면 그 선택자에 --text-input을 주세요. 본문 글자를 따라간 것이
     * 대개의 원인인데, 본문은 15px이라 여기서는 쓸 수 없습니다.
     */
    expect(tooSmall).toEqual([]);
  });

  it('실제로 검사할 칸을 찾아냈다', () => {
    const fields = files.flatMap(rulesOf).filter((rule) => FIELD.test(rule.selector));

    // 선택자 규칙이 바뀌어 아무것도 안 잡히면 위 테스트가 무의미해집니다.
    expect(fields.length).toBeGreaterThan(3);
  });
});
