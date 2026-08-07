import { spawn, type ChildProcess } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';
import { installMapStub } from './browserMapStub';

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

/**
 * 지금 받침대에 올라와 있는 조각의 상태들.
 *
 * 카드는 화면 높이를 꽉 채우고 안쪽만 스크롤합니다. 이어붙인 긴 그림을 찍으면
 * 하단 고정 버튼이 맨 아래로 밀려서, 정작 확인하고 싶은 "판정 줄이 항상
 * 엄지에 닿는가"가 그림에서 사라집니다. 그래서 화면 한 장씩만 찍습니다.
 */
const SHOTS = [
  { query: '', out: 'screenshots/08-review-card.png' },
  { query: '?state=mismatch', out: 'screenshots/09-review-card-mismatch.png' },
  { query: '', out: 'screenshots/10-review-card-reject.png', clickReject: true },
  // 레이아웃을 깨는 입력. 테스트가 볼 수 없는 것을 그림으로 지킵니다.
  { query: '?state=spam', out: 'screenshots/11-review-card-spam.png' },
  /*
   * 정정 판정 카드. 속성·분류·핀 이동 세 줄이 한 카드에 쌓인 모습입니다.
   *
   * 이 카드는 지금까지 어느 그림에도 없었습니다. 줄이 늘어나면 판정 줄이
   * 아래로 밀리는데, 그 버튼이 엄지에 닿는지는 높이의 문제라 단위 테스트가
   * 볼 수 없습니다.
   */
  { query: '?state=edit-pin', out: 'screenshots/12-edit-review-card.png', selector: '.edit-card' },
];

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
    console.log(`\n${SHOTS.length}장을 저장했습니다.`);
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

  /*
   * 지도 SDK 요청을 밖으로 내보내지 않습니다.
   *
   * 지금 미리보기에는 지도가 없지만, 앞으로 지도를 쓰는 조각(위치 고르는 핀)이
   * 여기 올라옵니다. 그때 요청이 나가면 스크린샷 한 번이 지도 로드 한 번으로
   * 세어집니다. 사람이 보려고 찍는 그림에 그 값을 치를 이유가 없습니다.
   *
   * 차단을 조각을 올린 다음에 붙이면, 그 사이에 이미 나간 요청은 되돌릴 수
   * 없습니다. 필요해지기 전에 막아둡니다.
   */
  await page.route('https://maps.googleapis.com/**', (route) =>
    route.fulfill({ status: 200, contentType: 'application/javascript', body: '' }),
  );
  /*
   * 요청을 빈 응답으로 막았으니 google.maps는 아무도 만들어주지 않습니다.
   * 대역을 미리 심어야 지도를 쓰는 조각이 예외로 죽지 않고 그려집니다.
   * TypeScript가 클래스 이름을 보존하려고 넣는 __name 헬퍼는 브라우저 쪽에
   * 없어서, 아무것도 하지 않는 대역을 먼저 깔아둡니다.
   */
  await page.addInitScript({
    content: `globalThis.__name = globalThis.__name || ((value) => value);\n(${installMapStub.toString()})();`,
  });

  for (const shot of SHOTS) {
    // 상태를 해시가 아니라 쿼리로 넘깁니다. 해시는 문서를 다시 읽지 않아서
    // 두 상태가 같은 그림으로 나옵니다.
    await page.goto(`${URL}${shot.query}`, { waitUntil: 'networkidle' });
    // 조각이 그려질 때까지 기다립니다. 안 그러면 빈 화면을 찍습니다.
    await page.waitForSelector(shot.selector ?? '.review-card');
    if (shot.clickReject) await page.getByRole('button', { name: '거절' }).click();
    await page.screenshot({ path: shot.out });
    console.log(`  ${shot.out}`);
  }

  await browser.close();
}

function startDevServer(): ChildProcess {
  // npx를 거치면 종료할 때 껍데기만 죽고 실제 서버가 남아 포트를 붙잡습니다.
  return spawn('node_modules/.bin/vite', ['--port', String(PORT), '--strictPort'], {
    stdio: 'ignore',
    /*
     * 일부러 가짜 키를 덮어씁니다. .env.local에 진짜 키를 두신 분이 이 도구를
     * 돌려도 그 키가 브라우저로 넘어가지 않습니다. 위의 요청 차단과 함께
     * 두 겹입니다. 하나는 값을 없애고 하나는 길을 막습니다.
     */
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
