import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { CATEGORY_GLYPHS } from '../src/places/categoryGlyphs';
import { GLYPH_TRANSFORM, PIN_BODY_PATH, PIN_CONTACT, PIN_VIEWBOX } from '../src/places/pinShapes';

/**
 * 메신저에 링크를 붙여넣었을 때 뜨는 카드 그림을 만듭니다. `npm run og`.
 *
 * 카카오톡·슬랙·엑스는 주소를 받으면 그 문서의 og:image를 읽어 카드를
 * 그립니다. 없으면 주소 한 줄만 덩그러니 남습니다 -- 사람들이 링크를
 * 주고받는 자리가 대부분 메신저라, 이 그림이 사실상 첫인상입니다.
 *
 * ---- 카드가 지도처럼 보여야 합니다 ----
 *
 * 처음에는 아이콘처럼 그렸습니다. 분홍 판에 흰 핀 하나. 홈 화면에서는 그게
 * 맞지만 카드에서는 **그림이 빠진 자리표시자로** 보였습니다. 아이콘은 이미
 * 아는 앱을 60px에서 찾아내는 물건이고, 카드는 **모르는 사람에게 이게
 * 무엇인지 말하는** 물건이라 할 일이 다릅니다.
 *
 * 그래서 지도를 깝니다. 공원과 강과 길, 그 위에 카테고리 핀. 글자를 읽기
 * 전에 「장소를 모아둔 지도」인 것이 먼저 보입니다.
 *
 * ---- 핀은 지도에 찍히는 것과 같은 것입니다 ----
 *
 * markerIcon.ts가 그리는 층을 그대로 따릅니다 -- 그러데이션 몸통, 흰 테두리,
 * ink 안쪽 선, 발밑 그림자. 비슷하게 새로 그리면 카드의 핀과 앱을 열었을 때의
 * 핀이 미묘하게 달라지고, 그 어긋남은 설명할 수 없는 값싼 느낌으로 남습니다.
 *
 * ---- 가운데를 비워둡니다 ----
 *
 * 어떤 메신저는 카드를 가로로 자릅니다. 이름을 한가운데 두고 핀을 바깥으로
 * 돌리면, 잘려도 이름이 남습니다.
 */

const WIDTH = 1200;
const HEIGHT = 630;

/**
 * src/index.css의 값입니다. CSS 변수는 이 밖에서 안 읽혀서 옮겨 적습니다.
 * appIcons.ts가 --brand를 옮겨 적는 것과 같은 이유입니다.
 */
const BRAND = '#d62b6e';
const SURFACE_MAP = '#f8f8f8';
const PARK = '#d8efc9';
const WATER = '#cfe4fb';

/** 카테고리마다 tint / tint-hi / ink 셋. markerIcon.ts가 CSS에서 읽는 것과 같은 값입니다. */
const CATEGORIES = [
  { glyph: 'tree', tint: '#d8efc9', hi: '#ebf7e3', ink: '#2b5c15' },
  { glyph: 'cup', tint: '#fff0c7', hi: '#fff8e2', ink: '#7a4708' },
  { glyph: 'utensils', tint: '#ffddd2', hi: '#ffede7', ink: '#8e2b12' },
  { glyph: 'book', tint: '#cfe4fb', hi: '#e7f1fd', ink: '#12456f' },
  { glyph: 'bag', tint: '#f6d9e6', hi: '#fbecf2', ink: '#7d1f45' },
] as const;

/** 핀이 놓이는 자리와 크기. 가운데 이름 판을 피해 바깥으로 돌립니다. */
const PLACED = [
  { at: 0, x: 96, y: 96, h: 132 },
  { at: 1, x: 396, y: 44, h: 116 },
  { at: 2, x: 800, y: 52, h: 124 },
  { at: 3, x: 1032, y: 176, h: 112 },
  { at: 4, x: 152, y: 452, h: 124 },
  { at: 1, x: 604, y: 500, h: 108 },
  { at: 0, x: 966, y: 466, h: 128 },
];

const TITLE = '런던 나들이';

/**
 * 짧게 씁니다. description을 그대로 옮기지 않습니다.
 *
 * 카드에는 og:title과 og:description이 글자로 따로 붙습니다. 그림에까지 같은
 * 문장을 넣으면 한 카드에서 같은 말을 세 번 읽게 됩니다. 카드가 폭 300px로
 * 줄면 긴 문장은 어중간한 데서 접히기도 합니다.
 */
const TAGLINE = '아이와 함께 갈 만한 곳';

/** 길이 지나는 자리. 겹을 두 번 그리므로 한 곳에 적어둡니다. */
const ROADS = [
  '<path d="M-30 430 H 1230"/>',
  '<path d="M250 -30 V 660"/>',
  '<path d="M880 -30 V 660"/>',
  '<path d="M-30 90 L 420 90 L 620 -30"/>',
  '<path d="M1230 560 L 700 560 L 560 660"/>',
].join('');

/** 지도 바탕 -- 공원, 강, 길. 실제 런던이 아니라 지도로 읽히기만 하면 됩니다. */
function mapLayer(): string {
  return `
  <rect width="${WIDTH}" height="${HEIGHT}" fill="${SURFACE_MAP}"/>
  <g fill="${PARK}">
    <rect x="-40" y="330" width="330" height="250" rx="70"/>
    <rect x="880" y="-30" width="380" height="210" rx="66"/>
    <rect x="470" y="470" width="300" height="220" rx="60"/>
  </g>
  <path d="M-40 250 C 220 190, 340 340, 620 300 S 1010 150, 1260 210"
        stroke="${WATER}" stroke-width="74" fill="none" stroke-linecap="round"/>
  <g fill="none" stroke-linecap="round">
    <!--
      길을 두 겹으로 깝니다. 바탕(#f8f8f8)이 거의 흰색이라 흰 선만 그으면
      길이 안 보입니다. 실제 지도가 회색 바탕에 흰 길인 것도 같은 이유입니다.
    -->
    <g stroke="#e6e2ea" stroke-width="23">${ROADS}</g>
    <g stroke="#ffffff" stroke-width="16">${ROADS}</g>
  </g>`;
}

/** markerIcon.ts의 buildSvg와 같은 층을 쌓습니다. */
function marker({ at, x, y, h }: (typeof PLACED)[number]): string {
  const c = CATEGORIES[at];
  const w = (PIN_VIEWBOX.width / PIN_VIEWBOX.height) * h;
  const id = `${c.glyph}${x}`;

  return `
  <svg x="${x}" y="${y}" width="${w}" height="${h}" viewBox="0 0 ${PIN_VIEWBOX.width} ${PIN_VIEWBOX.height}" overflow="visible">
    <defs>
      <linearGradient id="g${id}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="${c.hi}"/><stop offset="0.62" stop-color="${c.tint}"/>
      </linearGradient>
      <filter id="d${id}" x="-40%" y="-40%" width="180%" height="180%">
        <feDropShadow dx="0" dy="2" stdDeviation="2.2" flood-color="rgb(58,40,64)" flood-opacity="0.34"/>
      </filter>
    </defs>
    <ellipse cx="${PIN_CONTACT.cx}" cy="${PIN_CONTACT.cy}" rx="${PIN_CONTACT.rx}" ry="${PIN_CONTACT.ry}" fill="rgb(58,40,64)" opacity="0.22"/>
    <g filter="url(#d${id})">
      <path d="${PIN_BODY_PATH}" fill="url(#g${id})" stroke="#ffffff" stroke-width="3" stroke-linejoin="round"/>
    </g>
    <path d="${PIN_BODY_PATH}" fill="none" stroke="${c.ink}" stroke-width="1.6" stroke-linejoin="round"/>
    <g transform="${GLYPH_TRANSFORM}" fill="${c.ink}"><path d="${CATEGORY_GLYPHS[c.glyph]}"/></g>
  </svg>`;
}

const html = `<style>
  html, body { margin: 0; }
  body {
    width: ${WIDTH}px; height: ${HEIGHT}px; position: relative; overflow: hidden;
    font-family: system-ui, sans-serif;
  }
  svg.map { position: absolute; inset: 0; }
  .plate {
    position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%);
    background: ${BRAND}; color: #fff; border-radius: 34px;
    padding: 42px 72px 48px; text-align: center;
    /* 지도 위에 얹힌 것으로 보이게 합니다. 그림자가 없으면 구멍처럼 보입니다. */
    box-shadow: 0 18px 44px rgba(58, 40, 64, 0.28);
    /* 한국어는 낱자 사이 아무 데서나 접힙니다. 없으면 어절 한가운데가 끊깁니다. */
    word-break: keep-all;
  }
  /*
   * 이름은 한 줄로 둡니다. 접히면 판이 세로로 커져 지도를 그만큼 덮고,
   * 카드가 작아졌을 때 두 줄이 뭉쳐 한 덩어리로 보입니다.
   */
  h1 { margin: 0; font-size: 84px; font-weight: 700; letter-spacing: -0.03em; white-space: nowrap; }
  /* 부제는 흐리게 둡니다. 같은 흰색이면 제목과 무게가 같아져 둘 다 안 읽힙니다. */
  p { margin: 14px 0 0; font-size: 36px; font-weight: 500; opacity: 0.9; }
</style>
<svg class="map" xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}">
  ${mapLayer()}
  ${PLACED.map(marker).join('')}
</svg>
<div class="plate"><h1>${TITLE}</h1><p>${TAGLINE}</p></div>`;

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
