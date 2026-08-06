import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { PIN_BODY_PATH, PIN_VIEWBOX } from '../src/places/pinShapes';

/**
 * 홈 화면에 저장했을 때 쓰이는 아이콘을 만듭니다. `npm run icons`.
 *
 * 그림을 새로 그리지 않습니다. 지도에 찍히는 핀을 그대로 씁니다 --
 * 표식은 새로 만드는 것이 아니라 이미 있는 것을 쓰는 쪽이 맞고, 그래야
 * 홈 화면의 아이콘과 지도 위의 핀이 같은 것으로 읽힙니다.
 *
 * 핀 모양이 바뀌면 아이콘도 같이 바뀌어야 하는데, 손으로 그린 PNG는 안
 * 따라옵니다. 그래서 PIN_BODY_PATH를 읽어서 만듭니다 -- 이 파일을 다시
 * 돌리면 늘 지금의 핀이 나옵니다.
 *
 * 브랜드색 판에 흰 기호는 사인 시스템의 문법입니다. 연한 바탕에 분홍 핀도
 * 해봤는데, 홈 화면의 다른 아이콘들 사이에서 씻겨 보입니다. 아이콘은
 * 60px에서 무엇인지 알아볼 수 있어야 하는 물건이라 대비가 먼저입니다.
 */

/** --brand. 값이 바뀌면 여기도 바꾸세요 -- CSS 변수는 이 밖에서 읽히지 않습니다. */
const BRAND = '#d62b6e';

/**
 * 핀이 차지하는 폭의 비율.
 *
 * 안드로이드의 maskable 아이콘은 가장자리를 잘라내고 가운데 80%만 남길 수
 * 있습니다. 0.46이면 그 안에 넉넉히 들어가서, 같은 그림 하나로 잘리는
 * 곳과 안 잘리는 곳을 다 덮습니다.
 */
const PIN_WIDTH_RATIO = 0.46;

/**
 * 위로 올리는 양(캔버스 높이 대비).
 *
 * 핀은 머리가 무겁고 꼬리가 가늡니다. 외곽 상자를 정중앙에 두면 무게
 * 중심이 아래로 처져 보입니다. 상자가 아니라 보이는 무게를 맞춥니다.
 */
const OPTICAL_LIFT = 0.035;

const SIZES = [
  { file: 'icon-192.png', px: 192 },
  { file: 'icon-512.png', px: 512 },
  /*
   * 아이폰은 매니페스트가 아니라 이쪽을 봅니다. 그리고 투명한 곳을 검게
   * 칠하므로 배경이 꽉 차 있어야 합니다 -- 아래 판이 그 역할입니다.
   */
  { file: 'apple-touch-icon.png', px: 180 },
];

function svg(px: number): string {
  const pinWidth = px * PIN_WIDTH_RATIO;
  const scale = pinWidth / PIN_VIEWBOX.width;
  const pinHeight = PIN_VIEWBOX.height * scale;
  const x = (px - pinWidth) / 2;
  const y = (px - pinHeight) / 2 - px * OPTICAL_LIFT;

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}" viewBox="0 0 ${px} ${px}">`,
    `<rect width="${px}" height="${px}" fill="${BRAND}"/>`,
    `<g transform="translate(${x} ${y}) scale(${scale})">`,
    `<path d="${PIN_BODY_PATH}" fill="#ffffff"/>`,
    `</g></svg>`,
  ].join('');
}

/** screenshot.ts와 같은 이유로 있는 브라우저를 직접 가리킵니다. */
const CHROMIUM_PATH = '/opt/pw-browsers/chromium-1194/chrome-linux/chrome';
const OUT_DIR = 'public';

mkdirSync(OUT_DIR, { recursive: true });

const browser = await chromium.launch({ executablePath: CHROMIUM_PATH });
try {
  const page = await browser.newPage();
  for (const { file, px } of SIZES) {
    await page.setViewportSize({ width: px, height: px });
    await page.setContent(
      `<style>html,body{margin:0}</style>${svg(px)}`,
      { waitUntil: 'load' },
    );
    writeFileSync(`${OUT_DIR}/${file}`, await page.screenshot({ omitBackground: false }));
    console.log(`  ${OUT_DIR}/${file}  ${px}x${px}`);
  }
} finally {
  await browser.close();
}

console.log(`\n${OUT_DIR}/ 에 저장했습니다.`);
