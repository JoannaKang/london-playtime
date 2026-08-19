import { globSync, readFileSync } from 'node:fs';

/**
 * 움직임은 토큰이 정한 시간으로만 일어납니다.
 *
 * 이 화면에서 움직임은 두 가지에만 답합니다 — "내 손가락이 닿았나"와
 * "이게 어디서 왔나". 답이 둘뿐이니 시간도 둘이면 됩니다(--dur-tap,
 * --dur-panel). 요소마다 120/240/300ms가 섞이기 시작하면 같은 화면의
 * 물건들이 서로 다른 물성을 갖게 되고, 그게 "목업을 엎어놓은 느낌"의
 * 다른 이름입니다. 크기 토큰을 여섯 개로 묶어둔 것과 같은 이유입니다.
 *
 * ---- animation에는 이름을 적은 예외만 둡니다 ----
 *
 * animation에는 성격이 다른 것이 섞여 있습니다. 토스트의 4초는 움직이는
 * 시간이 아니라 **사람이 한 줄을 읽는 시간**이고, 지도 로딩 문구의 0.4초
 * 지연은 "대개 그 전에 지도가 뜬다"는 관찰에서 나온 값입니다. 둘 다 움직임
 * 예산과 다른 근거를 갖고 있어서 같은 자로 재면 안 됩니다.
 *
 * 그렇다고 animation을 통째로 빼두면 거기가 구멍이 됩니다. 실제로 시트의
 * 탭 전환이 생짜 160ms로 예산 밖에 남아 있었고, 그게 탭을 넘길 때 깜빡이는
 * 원인의 하나였습니다. 그래서 **아래에 이름을 적은 것만** 빼고 나머지는
 * transition과 똑같이 잽니다.
 *
 * ---- 왜 CSS 파일을 읽어서 보는가 ----
 *
 * jsdom은 import한 CSS를 적용하지 않고 애니메이션을 돌리지도 않습니다.
 * 그리고 이건 실제로 몇 ms 동안 움직이는지가 아니라 "우리가 정한 예산을
 * 지켰는지"를 보는 것이라, 규칙이 적힌 자리를 그대로 읽는 편이 정직합니다.
 * inputZoom.test.ts와 같은 방식입니다.
 */

interface Rule {
  file: string;
  selector: string;
  body: string;
}

/**
 * 파일에서 CSS만 뽑습니다.
 *
 * `index.html`은 통째로 CSS가 아니라 `<style>` 안쪽만 CSS입니다. 첫 화면
 * 가림막이 거기 사는데 -- 리액트가 아직 없는 구간을 덮어야 해서 -- 그
 * 파일을 안 보면 **예산에 구멍이 하나 생깁니다.** 화면에서 제일 처음
 * 보이는 움직임이 아무 자에도 안 걸리게 됩니다.
 */
function cssOf(file: string): string {
  const raw = readFileSync(file, 'utf8');
  const css = file.endsWith('.html')
    ? [...raw.matchAll(/<style>([\s\S]*?)<\/style>/g)].map((match) => match[1]).join('\n')
    : raw;

  return css.replace(/\/\*[\s\S]*?\*\//g, '');
}

/** 아주 거친 파서입니다. 중첩 없는 평평한 CSS라 이걸로 충분합니다. */
function rulesOf(file: string): Rule[] {
  return [...cssOf(file).matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((match) => ({
    file,
    selector: match[1].trim(),
    body: match[2],
  }));
}

/** 한 규칙 안의 transition 선언들. */
function transitionsOf(rule: Rule): string[] {
  return [...rule.body.matchAll(/transition(?:-duration)?:\s*([^;}]*)/g)].map((m) => m[1].trim());
}

/** 한 규칙 안의 animation 선언들. */
function animationsOf(rule: Rule): string[] {
  return [...rule.body.matchAll(/animation(?:-duration)?:\s*([^;}]*)/g)].map((m) => m[1].trim());
}

/**
 * 움직임 예산으로 재지 않는 애니메이션.
 *
 * 시간이 움직임이 아니라 다른 것에서 나온 것들입니다. 새로 넣으려면
 * 그 시간이 어디서 나왔는지 여기에 적으세요 -- 적을 근거가 없으면
 * 그건 예외가 아니라 토큰을 써야 하는 움직임입니다.
 */
const NOT_MOTION: Record<string, string> = {
  'app-toast': '4초는 움직이는 시간이 아니라 사람이 한 줄을 읽는 시간입니다',
  'map-view-appear': '0.4초 지연은 "대개 그 전에 지도가 뜬다"는 관찰에서 나왔습니다',
  'veil-glyph':
    '3.2초는 움직이는 시간이 아니라 핀 머리 넷이 한 바퀴 도는 시간입니다. ' +
    '한 바퀴를 봐야 순환이라는 것이 읽힙니다',
};

describe('움직임 예산', () => {
  // index.html의 <style>도 함께 봅니다. 첫 화면 가림막이 거기 있습니다.
  const files = [...globSync('src/**/*.css'), 'index.html'];

  it('CSS 파일을 실제로 찾아본다', () => {
    // 글롭이 빗나가면 아래 테스트가 0개를 훑고 조용히 통과합니다.
    expect(files.length).toBeGreaterThan(5);
  });

  it('index.html의 움직임도 예산에 든다', () => {
    // 글롭에는 있는데 <style>을 못 뽑으면 그 파일만 조용히 빈 채로 지납니다.
    expect(rulesOf('index.html').flatMap(animationsOf).length).toBeGreaterThan(0);
  });

  it('transition 시간은 전부 토큰에서 온다', () => {
    const raw = files
      .flatMap(rulesOf)
      .flatMap((rule) =>
        transitionsOf(rule).map((value) => ({ ...rule, value })),
      )
      /*
       * "없음"은 시간이 아니라서 예산에 들지 않습니다.
       *
       * 0s는 누르는 순간을 즉시로 만드는 데 쓰고, none은 끄는 동안 시트가
       * 손가락에 붙어 있게 하는 데 씁니다. 둘 다 움직임을 만드는 선언이
       * 아니라 없애는 선언입니다.
       */
      .filter(({ value }) => value !== '0s' && value !== 'none')
      .filter(({ value }) => !value.includes('var(--dur-'))
      .map(({ file, selector, value }) => `${file} — ${selector} { transition: ${value} }`);

    /*
     * 실패하면 --dur-tap이나 --dur-panel을 쓰세요. 둘 다 안 맞는 움직임이면
     * 그건 시간을 새로 만들 일이 아니라 그 움직임이 필요한지 다시 볼 일입니다.
     */
    expect(raw).toEqual([]);
  });

  it('animation 시간도 토큰에서 온다', () => {
    const raw = files
      .flatMap(rulesOf)
      .flatMap((rule) => animationsOf(rule).map((value) => ({ ...rule, value })))
      // none과 0s는 시간이 아니라 "없음"이라 예산에 들지 않습니다.
      .filter(({ value }) => value !== 'none' && value !== '0s')
      .filter(({ value }) => !value.includes('var(--dur-'))
      // 이름을 적어둔 예외.
      .filter(({ value }) => !Object.keys(NOT_MOTION).some((name) => value.includes(name)))
      .map(({ file, selector, value }) => `${file} — ${selector} { animation: ${value} }`);

    /*
     * 실패하면 --dur-tap이나 --dur-panel을 쓰세요. 시간이 움직임이 아니라
     * 다른 것(읽는 시간, 관찰한 지연)에서 나온 것이라면 NOT_MOTION에 이름과
     * 근거를 적으세요. 근거를 못 적겠으면 그건 예외가 아닙니다.
     */
    expect(raw).toEqual([]);
  });

  it('예외에는 전부 근거가 적혀 있다', () => {
    const blank = Object.entries(NOT_MOTION)
      .filter(([, why]) => why.trim().length < 10)
      .map(([name]) => name);

    // 근거 없이 이름만 늘어나면 예외 목록이 곧 예산을 대신하게 됩니다.
    expect(blank).toEqual([]);
  });

  it('누르면 줄어드는 요소는 움직임을 줄여달라는 요청을 받는다', () => {
    const missing = files.filter((file) => {
      const pressShrinks = rulesOf(file).some(
        (rule) => /:active/.test(rule.selector) && /transform:\s*scale/.test(rule.body),
      );
      return pressShrinks && !readFileSync(file, 'utf8').includes('prefers-reduced-motion');
    });

    /*
     * 실패하면 그 파일에 @media (prefers-reduced-motion: reduce)를 넣고
     * transform: none으로 되돌리세요. 색까지 없애지는 마세요 — 눌렸다는 답
     * 자체가 사라지면 버튼을 눌러도 아무 일이 안 일어난 것이 됩니다.
     */
    expect(missing).toEqual([]);
  });

  it('실제로 검사할 transition을 찾아냈다', () => {
    const all = files.flatMap(rulesOf).flatMap(transitionsOf);

    // 정규식이 빗나가 0개를 훑으면 위 테스트가 전부 무의미해집니다.
    expect(all.length).toBeGreaterThan(2);
  });
});
