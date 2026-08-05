import { spawn, type ChildProcess } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { chromium, type BrowserContext, type Page } from 'playwright';
import { installMapStub } from './browserMapStub';

/**
 * 화면을 실제로 그려서 그림으로 남깁니다.
 *
 * 테스트는 레이아웃을 계산하지 않아서, 지도가 0 높이로 무너지거나 요소가
 * 서로 겹치는 문제를 하나도 잡지 못합니다. 실제로 이 프로젝트에서 발견된
 * 화면 문제는 전부 사람이 폰으로 열어 보고 알려준 것이었습니다.
 * 그 왕복을 없애기 위한 도구입니다.
 *
 * 지도 타일 자체는 볼 수 없습니다(스텁). 확인하는 건 우리가 만든 부분입니다.
 */

const PORT = 5199;
const BASE_URL = `http://localhost:${PORT}`;
const OUT_DIR = 'screenshots';

/** 아이폰 13 기준. 이 서비스는 사실상 모바일 전용입니다. */
const VIEWPORT = { width: 390, height: 844 };

/*
 * 지도에 세울 장소. 데이터베이스 행 모양 그대로입니다.
 *
 * 화면이 아니라 서버가 주는 모양으로 적습니다. camelCase로 적어두면
 * toPlaceRecords를 지나지 않는 길로 화면을 시험하게 되고, 그러면 실제
 * 배포에서만 깨지는 것을 여기서 못 잡습니다.
 *
 * 첫 번째가 시트를 여는 장소입니다. 묶음이 둘 이상 나오도록 속성을
 * 골고루 채웠습니다 — 묶음 하나짜리 시트로는 묶음 사이 경계를 볼 수 없습니다.
 */
const PLACE_ROWS = [
  {
    id: 'scenery',
    schema_version: 1,
    name: 'Scenery Cafe',
    address: '171 Union St, London SE1 0LN, UK',
    lat: 51.50366,
    lng: -0.0993,
    category_slug: 'cafe',
    summary:
      '스페셜티 커피 종류가 다양하고 테이블 간격이 넓어서 유모차 진입이 쉬워요. 안쪽에 아이들 책이 몇 권 있습니다.',
    attributes: {
      strollerIndoor: 'welcome',
      changingTable: false,
      highChair: true,
      noiseTolerance: 'relaxed',
      ageBands: ['baby', 'toddler'],
    },
    tags: [],
    photos: [],
    status: 'approved',
    created_at: '2026-07-14T09:00:00.000Z',
    updated_at: '2026-07-14T09:00:00.000Z',
  },
  {
    id: 'london-fields',
    schema_version: 1,
    name: 'London Fields Playground',
    address: 'London Fields West Side, London E8 3EU, UK',
    lat: 51.5405,
    lng: -0.0625,
    category_slug: 'park',
    summary: '모래놀이터가 넓고 그늘이 있어요. 물놀이는 여름에만 열어요.',
    attributes: { sandPlay: true, parkToilet: true, waterPlay: true, picnicTable: true },
    tags: [],
    photos: [],
    status: 'approved',
    created_at: '2026-07-20T09:00:00.000Z',
    updated_at: '2026-07-20T09:00:00.000Z',
  },
];

/**
 * 이 환경에는 브라우저가 미리 깔려 있습니다. Playwright가 자기 버전에 맞는
 * 브라우저를 새로 받으려 하지 않도록 있는 것을 직접 가리킵니다.
 */
const CHROMIUM_PATH = '/opt/pw-browsers/chromium-1194/chrome-linux/chrome';

async function main() {
  mkdirSync(OUT_DIR, { recursive: true });

  const server = startDevServer();
  try {
    await waitForServer();
    await capture();
  } finally {
    server.kill();
  }

  console.log(`\n${OUT_DIR}/ 에 저장했습니다.`);
}

async function capture() {
  const browser = await chromium.launch({ executablePath: CHROMIUM_PATH });
  const context = await browser.newContext({
    viewport: VIEWPORT,
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    locale: 'ko-KR',
  });
  const page = await context.newPage();

  // 지도 SDK 요청을 가로채 빈 응답을 줍니다. 그래야 로더가 성공으로 끝나고
  // 미리 심어둔 스텁으로 화면이 그려집니다. 실제 요청은 나가지 않습니다.
  await page.route('https://maps.googleapis.com/**', (route) =>
    route.fulfill({ status: 200, contentType: 'application/javascript', body: '' }),
  );

  /*
   * 장소 목록도 가로챕니다.
   *
   * 지도가 Supabase에서 직접 읽게 되면서 이 도구가 통째로 멈췄습니다.
   * 키가 없으니 목록이 비고, 핀이 없으니 시트를 열 수 없어 02번 이후가
   * 전부 안 찍혔습니다. 진짜 데이터베이스를 붙이면 그림이 그날 등록된
   * 장소에 따라 달라져서 비교할 수가 없기도 합니다.
   */
  await page.route('**/rest/v1/places*', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(PLACE_ROWS) }),
  );
  await page.addInitScript({ content: stubSource() });

  await page.goto(BASE_URL, { waitUntil: 'networkidle' });
  await markMapArea(page);

  await page.waitForSelector('.category-filter__chip');
  await shoot(page, '01-map');

  await openSheet(page, 0);
  await shoot(page, '02-sheet');

  /*
   * 두 번째 장소도 엽니다.
   *
   * 카테고리마다 뜨는 묶음이 다릅니다. 카페에는 '놀거리'가 통째로 없고
   * 공원에는 '들어가는 길'이 없습니다. 한 장만 찍으면 그 카테고리에서
   * 안 그려지는 묶음은 아무도 눈으로 못 봅니다.
   */
  await openSheet(page, 1);
  await shoot(page, '04-sheet-park');

  /*
   * 후기 탭도 찍습니다.
   *
   * 기본 탭이 정보라, 이것만 두면 후기 쪽은 아무도 눈으로 못 봅니다.
   * 지금은 후기가 없어서 빈 자리만 나오는데 그게 이 화면의 핵심입니다 —
   * 카테고리마다 다른 예시 문구가 실제로 어떻게 읽히는지가 여기서 드러납니다.
   */
  await page.getByRole('tab', { name: '방문 후기' }).click();
  await shoot(page, '08-sheet-reviews-empty');

  await capturePins(page);
  await captureSubmitFlow(context, page);

  await browser.close();
}

/**
 * 장소 등록 폼의 세 단계를 찍습니다.
 *
 * 위치는 스텁 지도로는 고를 수 없어서(리스너가 아무 일도 하지 않습니다)
 * 저장소에 초안을 미리 심어 통과시킵니다. 확인하려는 것은 각 단계의 화면이지
 * 지도 조작이 아닙니다.
 */
async function captureSubmitFlow(context: BrowserContext, page: Page) {
  await page.addInitScript((draft: string) => sessionStorage.setItem('london-playtime:draft', draft),
    JSON.stringify({
      location: { lat: 51.5296, lng: -0.0553 },
      address: 'E2 9PA',
      name: 'Dishoom Covent Garden',
      categorySlug: 'restaurant',
      summary: '유모차를 끌고 들어가도 자리를 옮겨주고, 아이 의자가 넉넉해요.',
      attributes: {},
    }),
  );
  await page.reload({ waitUntil: 'networkidle' });
  await markMapArea(page);

  await page.getByRole('button', { name: '장소 등록' }).click();
  await page.waitForSelector('.basics-step');
  await page.getByLabel('장소 이름').fill('Dishoom Covent Garden');
  await page.getByRole('radio', { name: /레스토랑/ }).click();
  await page
    .getByLabel('왜 좋았나요')
    .fill('유모차를 끌고 들어가도 자리를 옮겨주고, 아이 의자가 넉넉해요.');
  await shoot(page, '05-submit-basics');

  await page.getByRole('button', { name: '다음' }).click();
  await page.waitForSelector('.attr-step');
  await shoot(page, '06-submit-attributes');

  await page.getByRole('button', { name: '다음' }).click();
  await page.waitForSelector('.review-step');
  await shoot(page, '07-submit-review');

  await context.clearCookies();
}

interface MarkerStub {
  options: { icon?: { url?: string } };
  listeners: Record<string, () => void>;
}

/**
 * 스텁 함수를 브라우저로 옮길 때 쓸 소스입니다.
 *
 * TypeScript를 컴파일하면 클래스 이름을 보존하려고 __name이라는 헬퍼 호출이
 * 끼어드는데, 그 함수는 브라우저 쪽에 없어서 스텁이 통째로 실패합니다.
 * 아무것도 하지 않는 대역을 먼저 깔아둡니다.
 */
function stubSource(): string {
  return `globalThis.__name = globalThis.__name || ((value) => value);\n(${installMapStub.toString()})();`;
}

/**
 * 핀 그림만 따로 모아 지도에서 만나는 바탕색들 위에 늘어놓습니다.
 * 지도를 띄울 수 없으니 핀이 배경에 묻히는지를 이 방법으로 확인합니다.
 */
async function capturePins(page: Page) {
  const icons = await page.evaluate(() => {
    const markers = (window as unknown as Record<string, MarkerStub[]>).__mapStubMarkers;
    return markers.map((marker) => marker.options.icon?.url).filter((url): url is string => !!url);
  });

  const backgrounds = [
    ['지도 바탕', '#f5f3f0'],
    ['공원', '#c8e6c9'],
    ['물', '#aadaff'],
  ];

  const rows = backgrounds
    .map(
      ([name, color]) =>
        `<section style="background:${color}"><h2>${name}</h2><div>` +
        icons.map((url) => `<img src="${url}" alt="">`).join('') +
        '</div></section>',
    )
    .join('');

  await page.setContent(
    `<style>
      body { margin:0; font: 13px system-ui; }
      section { padding: 16px 20px; }
      h2 { margin: 0 0 8px; font-size: 12px; opacity: .7; }
      div { display: flex; align-items: flex-end; gap: 20px; }
      img { height: 52px; }
    </style>${rows}`,
  );
  await shoot(page, '03-pins', false);
}

/** 핀을 눌러 상세 시트를 엽니다. 이미 열려 있으면 닫고 다시 엽니다. */
async function openSheet(page: Page, index: number) {
  const close = page.getByRole('button', { name: '닫기' });
  if (await close.isVisible().catch(() => false)) {
    await close.click();
    await page.waitForSelector('.place-sheet', { state: 'detached' });
  }

  await page.evaluate((which: number) => {
    const markers = (window as unknown as Record<string, MarkerStub[]>).__mapStubMarkers;
    markers[which]?.listeners.click?.();
  }, index);
  // 시트는 role="dialog"가 아닙니다. 모달이 아니라서 뗐고, 대신 클래스로 찾습니다.
  await page.waitForSelector('.place-sheet');
}

async function shoot(page: Page, name: string, fullPage = false) {
  const path = `${OUT_DIR}/${name}.png`;
  await page.screenshot({ path, fullPage });
  console.log(`  ${path}`);
}

/** 지도 자리를 스텁으로 착각하지 않게 표시해 둡니다. */
async function markMapArea(page: Page) {
  await page.addStyleTag({
    content: `.map-view__canvas {
      background: #e8e4de;
      display: flex; align-items: center; justify-content: center;
    }
    .map-view__canvas::after {
      content: '지도 자리 (스텁)';
      color: #9b9188; font: 13px system-ui;
    }`,
  });
}

function startDevServer(): ChildProcess {
  // npx를 거치면 종료할 때 껍데기만 죽고 실제 서버가 남아 포트를 붙잡습니다.
  // 그러면 다음 실행이 옛 서버에 붙어 바뀐 설정이 반영되지 않습니다.
  return spawn('node_modules/.bin/vite', ['--port', String(PORT), '--strictPort'], {
    stdio: 'ignore',
    detached: false,
    env: {
      ...process.env,
      // 키가 없으면 앱이 곧바로 설정 오류 화면으로 갑니다. 요청은 어차피
      // 가로채므로 값 자체는 쓰이지 않습니다. 다만 있어야 부르기는 합니다 —
      // 설정이 없으면 목록을 아예 부르지 않아서 가로챌 요청도 없습니다.
      VITE_GOOGLE_MAPS_API_KEY: 'screenshot-stub',
      VITE_SUPABASE_URL: 'https://screenshot.stub',
      VITE_SUPABASE_PUBLISHABLE_KEY: 'screenshot-stub',
    },
  });
}

async function waitForServer() {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    try {
      const response = await fetch(BASE_URL);
      if (response.ok) return;
    } catch {
      // 아직 안 떴습니다.
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error('개발 서버가 뜨지 않았습니다.');
}

await main();
