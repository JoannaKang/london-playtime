import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { PIN_BODY_PATH, PIN_VIEWBOX } from '../src/places/pinShapes';

/**
 * 메신저에 링크를 붙여넣었을 때 뜨는 카드 그림을 만듭니다. `npm run og`.
 *
 * 카카오톡·슬랙·엑스는 주소를 받으면 그 문서의 og:image를 읽어 카드를
 * 그립니다. 없으면 주소 한 줄만 덩그러니 남습니다 -- 사람들이 링크를
 * 주고받는 자리가 대부분 메신저라, 이 그림이 첫인상입니다.
 *
 * 아이콘과 같은 문법입니다. 브랜드색 판에 흰 핀. 홈 화면 아이콘과 채팅방
 * 카드가 같은 것으로 읽혀야 하고, 그림을 따로 그리면 핀이 바뀔 때 한쪽만
 * 남습니다. 그래서 여기서도 PIN_BODY_PATH를 읽습니다.
 *
 * ---- 왜 그림에 이름을 또 쓰나 ----
 *
 * 카드에는 og:title이 글자로 따로 붙습니다. 겹쳐 보이지만, 카드가 작게
 * 뜨는 곳에서는 그림만 보이고 글자는 잘립니다. 그림 안에 이름이 없으면
 * 분홍 판에 핀 하나가 무엇인지 모른 채 지나갑니다.
 *
 * ---- 크기 ----
 *
 * 1200x630은 대부분의 메신저가 "큰 카드"로 그려주는 비율입니다. 이보다
 * 작으면 옆에 붙는 작은 섬네일이 되고, 그러면 안의 글자를 못 읽습니다.
 */

/** --brand. appIcons.ts와 같은 이유로 여기 적혀 있습니다 -- CSS 변수는 이 밖에서 안 읽힙니다. */
const BRAND = '#d62b6e';

const WIDTH = 1200;
const HEIGHT = 630;

/** 핀 높이. 제목보다 커야 판을 지배하는 것이 그림이 됩니다. */
const PIN_HEIGHT = 168;

const TITLE = '런던 나들이';

/**
 * 짧게 씁니다. description을 그대로 옮기지 않습니다.
 *
 * 카드에는 og:title과 og:description이 글자로 따로 붙습니다. 그림에까지
 * 같은 문장을 넣으면 한 카드에서 같은 말을 세 번 읽게 됩니다.
 *
 * 길이도 이유입니다. 카드는 폭 300px 언저리로 줄어드는데, 그러면 한 줄에
 * 다 안 들어가 어중간한 데서 접힙니다. 접히지 않을 만큼만 씁니다.
 */
const TAGLINE = '아이와 함께 갈 만한 곳';

function pin(): string {
  const scale = PIN_HEIGHT / PIN_VIEWBOX.height;

  return [
    `<svg xmlns="http://www.w3.org/2000/svg"`,
    ` width="${PIN_VIEWBOX.width * scale}" height="${PIN_HEIGHT}"`,
    ` viewBox="0 0 ${PIN_VIEWBOX.width} ${PIN_VIEWBOX.height}">`,
    `<path d="${PIN_BODY_PATH}" fill="#ffffff"/>`,
    `</svg>`,
  ].join('');
}

const html = `<style>
  html, body { margin: 0; }
  body {
    width: ${WIDTH}px; height: ${HEIGHT}px;
    background: ${BRAND};
    display: flex; flex-direction: column;
    align-items: center; justify-content: center;
    gap: 40px;
    font-family: system-ui, sans-serif;
    color: #ffffff;
    /*
     * 카드가 잘리는 곳이 있습니다. 가장자리에 아무것도 두지 않으면
     * 어디를 잘라도 알맹이가 남습니다.
     */
    padding: 0 120px; box-sizing: border-box;
    text-align: center;
    /*
     * 한국어는 낱자 사이 아무 데서나 접힙니다. 이것이 없으면 "찾아보세 /
     * 요."처럼 어절 한가운데가 끊깁니다.
     */
    word-break: keep-all;
  }
  h1 { margin: 0; font-size: 96px; font-weight: 700; letter-spacing: -0.02em; }
  /* 부제는 흐리게 둡니다. 같은 흰색이면 제목과 무게가 같아져 둘 다 안 읽힙니다. */
  p { margin: 0; font-size: 46px; font-weight: 500; opacity: 0.86; }
</style>
${pin()}
<h1>${TITLE}</h1>
<p>${TAGLINE}</p>`;

/** appIcons.ts와 같은 이유로 있는 브라우저를 직접 가리킵니다. */
const CHROMIUM_PATH = '/opt/pw-browsers/chromium-1194/chrome-linux/chrome';
const OUT = 'public/og.png';

mkdirSync('public', { recursive: true });

const browser = await chromium.launch({ executablePath: CHROMIUM_PATH });
try {
  const page = await browser.newPage();
  await page.setViewportSize({ width: WIDTH, height: HEIGHT });
  await page.setContent(html, { waitUntil: 'load' });
  writeFileSync(OUT, await page.screenshot());
} finally {
  await browser.close();
}

console.log(`${OUT}  ${WIDTH}x${HEIGHT}`);
