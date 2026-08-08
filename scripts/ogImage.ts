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
 * ---- 그림에 글자를 넣지 않습니다 ----
 *
 * 이름과 설명은 카드에 글자로 따로 붙습니다. 그림에까지 얹으면 같은 말이
 * 두 번 나오고, 그러자고 판을 깔면 그 판이 정작 보여줘야 할 지도를 덮습니다.
 *
 * 글자가 없으니 어디를 잘라도 잃을 것이 없습니다. 대신 핀을 한쪽에 몰지
 * 않고 고르게 흩습니다 -- 가운데만 남겨도, 한쪽만 남겨도 지도로 보입니다.
 */

const WIDTH = 1200;
const HEIGHT = 630;

/**
 * src/index.css의 값입니다. CSS 변수는 이 밖에서 안 읽혀서 옮겨 적습니다.
 * appIcons.ts가 --brand를 옮겨 적는 것과 같은 이유입니다.
 */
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

/**
 * 핀이 놓이는 자리와 크기.
 *
 * 줄을 맞추지 않습니다. 격자로 두면 지도가 아니라 표로 보입니다. 크기도
 * 조금씩 다릅니다 -- 같으면 무늬가 되고, 다르면 멀고 가까운 것이 됩니다.
 */
const PLACED = [
  { at: 1, x: 232, y: 74, h: 122 },
  { at: 3, x: 622, y: 52, h: 132 },
  { at: 2, x: 978, y: 96, h: 116 },
  { at: 0, x: 62, y: 254, h: 136 },
  { at: 4, x: 442, y: 232, h: 152 },
  { at: 1, x: 828, y: 268, h: 126 },
  { at: 3, x: 254, y: 438, h: 124 },
  { at: 0, x: 618, y: 462, h: 118 },
  { at: 2, x: 962, y: 434, h: 130 },
];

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

const html = `<style>html, body { margin: 0; }</style>
<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}">
  ${mapLayer()}
  ${PLACED.map(marker).join('')}
</svg>`;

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
