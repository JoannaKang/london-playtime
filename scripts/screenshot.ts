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
  await page.addInitScript({ content: stubSource() });

  await page.goto(BASE_URL, { waitUntil: 'networkidle' });
  await markMapArea(page);

  await page.waitForSelector('.category-filter__chip');
  await shoot(page, '01-map');

  await page.evaluate(() => {
    const markers = (window as unknown as Record<string, MarkerStub[]>).__mapStubMarkers;
    markers[0]?.listeners.click?.();
  });
  await page.waitForSelector('[role="dialog"]');
  await shoot(page, '02-sheet');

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
      // 키가 없으면 앱이 곧바로 설정 오류 화면으로 갑니다. 지도 요청은
      // 어차피 가로채므로 값 자체는 쓰이지 않습니다.
      VITE_GOOGLE_MAPS_API_KEY: 'screenshot-stub',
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
