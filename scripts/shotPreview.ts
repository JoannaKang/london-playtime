import { spawn, type ChildProcess } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';

/**
 * 아직 앱에 붙지 않은 조각을 폰 화면 크기로 그려서 그림으로 남깁니다.
 *
 * npm run shot은 완성된 화면을 찍습니다. 하지만 입력 칸 하나를 만들 때마다
 * 앱에 임시로 끼워넣었다 빼는 것은 번거롭고, 그 과정에서 App.tsx를 건드리면
 * 커밋에 관계없는 변경이 섞입니다. 이 도구는 preview.html만 열어 조각을 봅니다.
 *
 * 이 프로젝트에서 발견된 화면 문제는 전부 사람이 폰으로 열어보고 알려준
 * 것이었습니다. 그 왕복을 줄이는 것이 목적입니다.
 */

const PORT = 5198;
const URL = `http://localhost:${PORT}/preview.html`;
const OUT = 'screenshots/04-submit-fields.png';

/** 아이폰 13 기준. 이 서비스는 사실상 모바일 전용입니다. */
const VIEWPORT = { width: 390, height: 844 };

/** 이 환경에 미리 깔린 브라우저입니다. Playwright가 새로 받지 않게 직접 가리킵니다. */
const CHROMIUM_PATH = '/opt/pw-browsers/chromium-1194/chrome-linux/chrome';

async function main() {
  mkdirSync('screenshots', { recursive: true });

  const server = startDevServer();
  try {
    await waitForServer();
    await capture();
    console.log(`\n${OUT} 에 저장했습니다.`);
  } finally {
    server.kill();
  }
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

  await page.goto(URL, { waitUntil: 'networkidle' });
  // 첫 칸이 그려질 때까지 기다립니다. 안 그러면 빈 화면을 찍습니다.
  await page.waitForSelector('.bool-field');
  // 칸이 화면보다 길어서 잘립니다. 전체를 이어붙여 한 장으로 만듭니다.
  await page.screenshot({ path: OUT, fullPage: true });

  await browser.close();
}

function startDevServer(): ChildProcess {
  // npx를 거치면 종료할 때 껍데기만 죽고 실제 서버가 남아 포트를 붙잡습니다.
  return spawn('node_modules/.bin/vite', ['--port', String(PORT), '--strictPort'], {
    stdio: 'ignore',
    // 미리보기는 지도를 쓰지 않지만, 키가 없으면 앱 모듈이 뜨다 멈춥니다.
    env: { ...process.env, VITE_GOOGLE_MAPS_API_KEY: 'preview-stub' },
  });
}

async function waitForServer() {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    try {
      if ((await fetch(URL)).ok) return;
    } catch {
      // 아직 안 떴습니다.
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error('개발 서버가 뜨지 않았습니다.');
}

await main();
