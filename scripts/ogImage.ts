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

/*
 * 공원과 강은 **일부러 카테고리 색과 다르게** 둡니다.
 *
 * 전에는 공원이 #d8efc9로 park tint와 글자 하나까지 같았습니다. 그래서 공원
 * 위에 놓인 tree 핀이 배경에 녹아 없어졌습니다 -- 남는 구분선이 ink 1.6유닛
 * 뿐인데 300px로 줄면 0.91px이라 안티에일리어싱이 절반을 먹습니다. 강(#cfe4fb)
 * 과 library tint도 같은 값이었고, book 핀을 강 위로 옮기는 순간 같은 일이
 * 벌어질 자리였습니다.
 *
 * 바탕은 핀보다 한 단계 진하게 갑니다. 핀이 주인공이므로 바탕이 밝기에서
 * 이기면 안 되고, 같아도 안 됩니다.
 */
const PARK = '#c8e7b0';
const WATER = '#bdd9f8';

/**
 * 카테고리마다 tint / tint-hi / ink 셋. markerIcon.ts가 CSS에서 읽는 것과 같은 값입니다.
 *
 * **여덟 개를 다 씁니다.** 다섯 개만 쓰던 때는 따뜻한 색만 남아서 카드가
 * 「음식점 지도」로 읽혔습니다. 빠졌던 셋 -- 뮤지엄·베이비클래스·실내놀이터 --
 * 이 하필 이 지도를 일반 맛집 지도와 구별해 주는 것들입니다.
 *
 * 이름으로 씁니다. `at: 3`으로 두면 그게 무엇인지 알려고 위로 올라가야 합니다.
 */
const CATEGORIES = {
  park: { glyph: 'tree', tint: '#d8efc9', hi: '#ebf7e3', ink: '#2b5c15' },
  cafe: { glyph: 'cup', tint: '#fff0c7', hi: '#fff8e2', ink: '#7a4708' },
  restaurant: { glyph: 'utensils', tint: '#ffddd2', hi: '#ffede7', ink: '#8e2b12' },
  library: { glyph: 'book', tint: '#cfe4fb', hi: '#e7f1fd', ink: '#12456f' },
  shopping: { glyph: 'bag', tint: '#f6d9e6', hi: '#fbecf2', ink: '#7d1f45' },
  museum: { glyph: 'building-columns', tint: '#ddd5fb', hi: '#ede9fd', ink: '#422c97' },
  class: { glyph: 'music-notes', tint: '#c6efe3', hi: '#e0f7f1', ink: '#0a5b4f' },
  indoorplay: { glyph: 'slide-rungs', tint: '#afeefb', hi: '#d8f6fd', ink: '#004f5c' },
} as const;

/**
 * 핀이 놓이는 자리와 크기.
 *
 * 줄을 맞추지 않습니다. 격자로 두면 지도가 아니라 표로 보입니다. 크기도
 * 조금씩 다릅니다 -- 같으면 무늬가 되고, 다르면 멀고 가까운 것이 됩니다.
 *
 * 「맞추지 않는다」고 적어두고 실제로는 맞춰져 있던 적이 있습니다. y가
 * 103/121/141, 290/306/316, 484/486/507이라 행 안쪽 편차가 행 간격의 1/5,
 * 즉 지터를 준 격자였습니다. 가로 띠 세 개로 보입니다. **값을 바꾸면 눈으로
 * 확인하세요.** 주석은 의도를 적을 뿐 좌표를 검사하지 않습니다.
 *
 * **h는 146 아래로 내리지 마세요.** 300px 카드에서의 글리프 크기가
 * `0.0865 x h`입니다. categoryGlyphs.ts가 구분 가능 여부를 판정한 기준이
 * 13px인데, h가 146이면 12.6px으로 겨우 그 근방입니다. 전에 116~152로
 * 두었을 때는 아홉 중 여덟이 기준선 아래였고, utensils는 포크와 나이프가
 * 붙어 「TT」 한 덩어리가 됐습니다.
 */
const PLACED: { at: keyof typeof CATEGORIES; x: number; y: number; h: number }[] = [
  { at: 'cafe', x: 103, y: 60, h: 150 },
  { at: 'restaurant', x: 332, y: 24, h: 156 },
  { at: 'library', x: 591, y: 89, h: 148 },
  { at: 'class', x: 890, y: 40, h: 146 },
  { at: 'shopping', x: 447, y: 237, h: 164 },
  { at: 'indoorplay', x: 47, y: 291, h: 158 },
  { at: 'museum', x: 760, y: 242, h: 152 },
  { at: 'restaurant', x: 237, y: 446, h: 150 },
  { at: 'park', x: 985, y: 427, h: 154 },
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

      두 폭의 차이가 케이싱이 실제로 보이는 폭입니다. 23이었을 때는 변당
      3.5px이라 300px로 줄면 0.875px -- 서브픽셀이라 렌더된 색이 #e6e2ea가
      아니라 #ebe8ee로 희석됐고, 150px에서는 길이 아예 사라졌습니다. 폭을
      27로 벌려 변당 5.5px을 확보합니다. 색만 진하게 해서는 안 됩니다.
    -->
    <g stroke="#dad4de" stroke-width="27">${ROADS}</g>
    <g stroke="#ffffff" stroke-width="16">${ROADS}</g>
  </g>`;
}

/**
 * markerIcon.ts의 SHADOW_RGB와 같은 값입니다.
 *
 * 한동안 rgb(58,40,64)로 적혀 있었습니다. 합성 후 차이가 3/255라 눈으로는
 * 못 잡지만, 그림자 색이 둘로 갈려 있다는 사실 자체가 다음 사람을 헷갈리게
 * 합니다. markerIcon.ts를 고치면 여기도 고쳐야 합니다.
 */
const SHADOW_RGB = '42,31,48';

/** markerIcon.ts의 buildSvg와 같은 층을 쌓습니다. */
function marker({ at, x, y, h }: (typeof PLACED)[number], i: number): string {
  const c = CATEGORIES[at];
  const w = (PIN_VIEWBOX.width / PIN_VIEWBOX.height) * h;
  /*
   * 자리 번호입니다. 전에는 `글리프 + x`로 만들었는데, 같은 글리프가 같은 x에
   * 두 번 놓이면 id가 겹치고 SVG는 먼저 정의된 것을 **조용히** 씁니다.
   * 그라디언트가 엉뚱한 핀에 붙고 오류는 안 납니다.
   */
  const id = `p${i}`;

  return `
  <svg x="${x}" y="${y}" width="${w}" height="${h}" viewBox="0 0 ${PIN_VIEWBOX.width} ${PIN_VIEWBOX.height}" overflow="visible">
    <defs>
      <linearGradient id="g${id}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="${c.hi}"/><stop offset="0.62" stop-color="${c.tint}"/>
      </linearGradient>
      <filter id="d${id}" x="-40%" y="-40%" width="180%" height="180%">
        <feDropShadow dx="0" dy="2" stdDeviation="2.2" flood-color="rgb(${SHADOW_RGB})" flood-opacity="0.34"/>
      </filter>
      <!--
        접지 타원을 흐립니다. 이게 빠져 있어서 발밑에 경계가 딱 떨어지는
        회색 타원이 놓였고, 그림자가 아니라 별개의 물체로 읽혔습니다.
        markerIcon.ts의 #contact와 같은 값입니다.
      -->
      <filter id="c${id}" x="-60%" y="-200%" width="220%" height="500%">
        <feGaussianBlur stdDeviation="1.1"/>
      </filter>
    </defs>
    <ellipse cx="${PIN_CONTACT.cx}" cy="${PIN_CONTACT.cy}" rx="${PIN_CONTACT.rx}" ry="${PIN_CONTACT.ry}" fill="rgb(${SHADOW_RGB})" opacity="0.22" filter="url(#c${id})"/>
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
  ${PLACED.map((p, i) => marker(p, i)).join('')}
</svg>`;

/** appIcons.ts와 같은 이유로 있는 브라우저를 직접 가리킵니다. */
const CHROMIUM_PATH = '/opt/pw-browsers/chromium-1194/chrome-linux/chrome';
/*
 * 그림을 고치면 여기 숫자를 올리고 index.html의 og:image도 함께 바꿉니다.
 * 이유는 그쪽 주석에 적었습니다 -- 카카오가 주소 단위로 캐시합니다.
 */
const OUT = 'public/og-2.png';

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
