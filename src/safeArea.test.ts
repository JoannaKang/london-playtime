import { globSync, readFileSync } from 'node:fs';

/**
 * 화면을 꽉 채우는 것은 위쪽 안전 영역을 받아야 합니다.
 *
 * index.html에 viewport-fit=cover가 있어서 화면이 상태 표시줄과 다이내믹
 * 아일랜드 아래까지 뻗습니다. 지도에는 그게 맞습니다 -- 끝까지 차 있어야
 * 넓어 보이고, 시계와 겹칠 글자도 없습니다.
 *
 * 그런데 그 위에 덮이는 폼들은 읽는 화면입니다. 그대로 두면 제목과 닫기
 * 버튼이 시계·배터리 아래로 파고들어 글자가 겹치고 버튼이 안 눌립니다.
 *
 * ---- 브라우저에서는 안 보입니다 ----
 *
 * 사파리로 열면 상태 표시줄이 사파리 것이라 env()가 0이고, 아무 일도
 * 일어나지 않습니다. 이 문제는 **홈 화면에 저장해서 열 때만** 드러납니다.
 * 그래서 실기로 확인하기 전까지 아무도 모르고, 확인하려면 설치부터 해야
 * 합니다. 후기 폼과 정정 폼이 실제로 그 상태였습니다 -- 장소 등록 폼만
 * 안전 영역을 받고 있었고 나중에 만든 둘은 그 규칙을 몰랐습니다.
 *
 * 규칙을 아는 사람이 있어야 지켜지는 것을 검사로 바꿉니다.
 * inputZoom.test.ts와 같은 방식입니다.
 */

/**
 * 화면을 통째로 **가리는** 규칙.
 *
 * inset: 0만으로는 부족합니다. 지도 로딩 문구와 핀 조준선도 그렇게 깔리는데,
 * 둘 다 가운데 정렬이고 바탕이 없어서 상태 표시줄에 닿을 내용이 없습니다.
 * 걸러내야 하는 것은 **뒤를 가리고 그 위에 자기 화면을 세우는 것**이고,
 * 그건 바탕색을 갖습니다.
 */
const COVERS_SCREEN = (body: string) =>
  /position:\s*(?:absolute|fixed)/.test(body) &&
  /inset:\s*0/.test(body) &&
  /background:/.test(body);

describe('위쪽 안전 영역', () => {
  const files = globSync('src/**/*.css');

  it('CSS 파일을 실제로 찾아본다', () => {
    // 글롭이 빗나가면 아래 테스트가 0개를 훑고 조용히 통과합니다.
    expect(files.length).toBeGreaterThan(5);
  });

  it('화면을 꽉 채우는 것은 전부 위쪽 안전 영역을 받는다', () => {
    const missing = files.filter((file) => {
      const css = readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
      const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)];
      const coversScreen = rules.some((rule) => COVERS_SCREEN(rule[2]));

      return coversScreen && !css.includes('safe-area-inset-top');
    });

    /*
     * 실패하면 그 규칙에 padding-top: env(safe-area-inset-top, 0px)을 주세요.
     * 배경은 끝까지 채우되 내용만 내리는 것이 요점입니다 -- 상자를 줄이면
     * 상태 표시줄 자리에 흰 띠가 생깁니다.
     *
     * 지도처럼 일부러 끝까지 차야 하는 것이라면, 그건 이 검사에 걸리는
     * 선택자를 갖고 있지 않은지 먼저 확인하세요.
     */
    expect(missing).toEqual([]);
  });

  it('실제로 검사할 것을 찾아냈다', () => {
    const covering = files.filter((file) => {
      const css = readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
      return [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].some((rule) => COVERS_SCREEN(rule[2]));
    });

    // 정규식이 빗나가 0개를 훑으면 위 테스트가 무의미해집니다.
    expect(covering.length).toBeGreaterThan(2);
  });
});
