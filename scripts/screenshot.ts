import { spawn, type ChildProcess } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { chromium, type BrowserContext, type Page, type Route } from 'playwright';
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
const VIEWPORT = { width: 402, height: 874 };

/*
 * 아이폰 SE·13 mini. 지금 쓰이는 것 중 제일 좁습니다.
 *
 * 402px 하나만 찍고 있었더니 「영업시간·리뷰 보기」가 375px에서 1px 넘치는
 * 것을 아무도 못 봤습니다. 402에서는 12.5px이 남아서 멀쩡해 보입니다.
 * 글자가 꽉 차는 자리는 제일 좁은 폭에서 한 번 더 봐야 합니다.
 */
const VIEWPORT_NARROW = { width: 375, height: 667 };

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
/*
 * 후기는 두 번째 장소(공원)에만 답니다.
 *
 * 카페 시트에서는 빈 자리를, 공원에서는 목록을 봅니다. 한쪽만 찍으면 둘 중
 * 하나는 아무도 눈으로 못 봅니다. 날짜를 일부러 벌려서 "며칠 전"과 연월
 * 두 가지 표기가 한 화면에 함께 나오게 했습니다.
 */
const REVIEW_ROWS = [
  {
    id: 'rev-1',
    place_id: 'london-fields',
    body: '물놀이터는 올여름 6월 첫 주부터 열었어요. 수건이랑 갈아입을 옷 꼭 챙기세요.',
    /*
     * 가로와 세로를 한 장씩 답니다.
     *
     * 높이만 고정하고 폭은 사진이 정하는 규칙이라, 한쪽만 찍으면 그 규칙이
     * 실제로 무슨 모양이 되는지 아무도 못 봅니다.
     */
    photos: [
      { path: '2026-08/land.jpg', width: 1600, height: 1200 },
      { path: '2026-08/port.jpg', width: 1200, height: 1600 },
    ],
    status: 'approved',
    created_at: new Date(Date.now() - 3 * 86_400_000).toISOString(),
  },
  {
    id: 'rev-2',
    place_id: 'london-fields',
    body: '공원 남쪽 문으로 들어가면 놀이터가 훨씬 가까워요. 정문은 한참 걸어야 해요.',
    photos: [{ path: '2026-08/gate.jpg', width: 1200, height: 1600 }],
    status: 'approved',
    created_at: '2026-03-14T10:00:00.000Z',
  },
  {
    id: 'rev-3',
    place_id: 'london-fields',
    body: '카페 옆 화장실에 기저귀 갈이대가 생겼어요.',
    photos: [],
    status: 'approved',
    created_at: '2025-08-02T10:00:00.000Z',
  },
];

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
      // 유모차 반입 바로 옆자리입니다. 둘이 나란히 서야 「유모차 여러 대」가
      // 왜 「들어가는 길」에 있는지가 그림에서 보입니다 -- 이 이름은 시트가
      // 묶음의 질문을 안 그린다는 사실을 메우려고 고른 것입니다.
      groupTable: 'roomy',
      changingTable: false,
      highChair: true,
      noiseTolerance: 'relaxed',
      ageBands: ['baby', 'toddler'],
    },
    tags: [],
    photos: [],
    /*
     * 링크 둘. 하나만 두면 여러 개일 때의 모양을 아무도 못 봅니다.
     *
     * 썸네일 경로는 실제로 없는 파일입니다. 그림이 안 뜨는 카드가 어떻게
     * 보이는지도 함께 봐야 해서 일부러 그대로 둡니다.
     */
    links: [
      { url: 'https://www.instagram.com/reel/Abc/', kind: 'video', thumbPath: '2026-08/a.jpg' },
      { url: 'https://www.hackney.gov.uk/libraries', kind: 'page', title: '해크니 도서관 행사 일정' },
    ],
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
    /*
     * 그림 없는 링크 하나뿐인 경우. 카페와 나란히 봐야 하는 짝입니다.
     *
     * 카페에는 그림 있는 링크가 섞여 있어서 둘 다 4:5 틀을 잡습니다.
     * 여기는 맞출 상대가 없어서 한 줄로 눕습니다. 한쪽만 찍어두면 다음에
     * 누가 규칙을 되돌려도 스크린샷으로는 안 드러납니다.
     */
    links: [{ url: 'https://www.cityoflondon.gov.uk/barbican-library', kind: 'page' }],
    attributes: {
      sandPlay: true,
      parkToilet: true,
      waterPlay: true,
      picnicTable: true,
      ageBands: ['preschool', 'school', 'baby', 'toddler'],
    },
    tags: [],
    photos: [],
    status: 'approved',
    created_at: '2026-07-20T09:00:00.000Z',
    updated_at: '2026-07-20T09:00:00.000Z',
    facts_checked_at: '2026-08-01T09:00:00.000Z',
  },
  /*
   * 실내놀이터. 새 카테고리의 핀과 시트를 눈으로 보려고 셋째를 둡니다.
   *
   * 이 자리가 없으면 새 카테고리를 넣어도 지도에서 그 핀을 아무도 못
   * 봅니다 -- 그림 대조표(03-pins)가 픽스처에 실제로 있는 카테고리만
   * 그리기 때문입니다. 색과 그림을 계산으로 통과시켜놓고 실물은 배포
   * 뒤에 처음 보는 일이 그래서 생깁니다.
   *
   * 세 신규 속성이 시트에서 어떻게 읽히는지도 여기서만 볼 수 있습니다.
   * 수영장을 shallowEnd로 둔 것은 일부러입니다 -- 가장 좋은 답만 넣어두면
   * caution 색조가 시트에서 어떻게 보이는지 아무도 확인하지 못합니다.
   */
  {
    id: 'britannia',
    schema_version: 1,
    name: 'Britannia Leisure Centre',
    address: '40 Hyde Rd, London N1 5JU, UK',
    lat: 51.5333,
    lng: -0.0806,
    category_slug: 'indoorplay',
    summary:
      '유아풀이 따로 있어서 돌쟁이도 앉아서 놀 수 있어요. 소프트플레이는 한 타임 한 시간이고 양말 필수예요.',
    attributes: {
      kidsPool: 'shallowEnd',
      softPlay: 'separate',
      changingTable: true,
      airConditioning: false,
      freeAdmission: false,
      ageBands: ['baby', 'toddler', 'preschool'],
    },
    tags: [],
    photos: [],
    status: 'approved',
    created_at: '2026-07-28T09:00:00.000Z',
    updated_at: '2026-07-28T09:00:00.000Z',
  },
  /*
   * 아이 극장. 「클래스·공연」이 공연도 받기로 한 뒤 처음 그려보는 시트입니다.
   *
   * 이 카테고리의 시트는 여태 클래스만 들어 있었고, 극장은 세 가지가 다릅니다.
   * 영문 이름이 길어서 시트 머리가 두 줄이 되고, 「놀거리」 묶음이 통째로 비고,
   * 「예약」이 맨 위에 옵니다. 셋 다 계산으로는 안 보이는 것들입니다.
   *
   * liftAccess를 stairsOnly로 둔 것은 일부러입니다 -- 런던 소극장은 실제로
   * 계단만 있는 곳이 흔하고, 가장 좋은 답만 넣어두면 caution 색조가 이
   * 카테고리에서 어떻게 보이는지 아무도 확인하지 못합니다.
   */
  {
    id: 'little-angel',
    schema_version: 1,
    name: 'Little Angel Theatre',
    address: '14 Dagmar Passage, London N1 2DN, UK',
    lat: 51.5387,
    lng: -0.0987,
    category_slug: 'class',
    summary:
      '인형극이라 대사가 적어서 영어를 몰라도 따라가요. 55분이고 중간 쉬는 시간 없이 한 번에 끝나요.',
    attributes: {
      bookingRequired: true,
      durationMinutes: 55,
      liftAccess: 'stairsOnly',
      changingTable: true,
      airConditioning: true,
      nursingRoom: false,
      ageBands: ['toddler', 'preschool'],
    },
    tags: [],
    photos: [],
    status: 'approved',
    created_at: '2026-08-02T09:00:00.000Z',
    updated_at: '2026-08-02T09:00:00.000Z',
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
    /*
     * 공유 버튼의 복사 경로를 그리려면 필요합니다. 헤드리스 크로미움에는
     * navigator.share가 없어서 우리 코드가 클립보드로 내려가는데, 권한이
     * 없으면 거기서 실패해 「복사하지 못했어요」 쪽 그림이 찍힙니다.
     */
    permissions: ['clipboard-write'],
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
  /*
   * 후기를 장소보다 먼저 등록합니다.
   *
   * 아래 장소 패턴은 끝이 별표라서 place_reviews 주소까지 함께 잡습니다.
   * 순서를 바꾸면 후기 요청에 장소 목록이 돌아오고, 그러면 후기 탭이 늘
   * 비어 보이는데 이유를 찾기가 아주 어렵습니다.
   */
  /*
   * 사진도 가로챕니다.
   *
   * 진짜 버킷을 붙이면 그림이 그날 올라온 사진에 따라 달라져 비교할 수가
   * 없습니다. 여기서는 크기와 배치만 보면 되므로 색만 다른 사각형을 줍니다.
   */
  await page.route('**/storage/v1/object/public/**', (route) => {
    const url = route.request().url();
    const [w, h] = url.includes('port') || url.includes('gate') ? [1200, 1600] : [1600, 1200];
    const fill = url.includes('gate') ? '#8a7f6a' : '#7fa86a';
    route.fulfill({
      status: 200,
      contentType: 'image/svg+xml',
      body: `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="100%" height="100%" fill="${fill}"/><text x="50%" y="50%" font-size="120" fill="#fff" text-anchor="middle">${w}×${h}</text></svg>`,
    });
  });

  await page.route('**/rest/v1/place_reviews*', (route) => {
    /*
     * 조건을 실제로 봅니다.
     *
     * 한동안 어떤 요청에나 같은 목록을 돌려줬습니다. 그랬더니 카페 시트에
     * 공원 후기가 떴는데, 그림만 보면 그럴듯해서 "빈 자리"라고 이름 붙인
     * 파일에 남의 후기 세 건이 들어 있는 것을 한참 몰랐습니다.
     * 목이 진짜보다 헐거우면 그림이 조용히 거짓말을 합니다.
     */
    const wanted = new URL(route.request().url()).searchParams.get('place_id');
    const rows = REVIEW_ROWS.filter((row) => wanted === `eq.${row.place_id}`);
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(rows) });
  });
  await page.route('**/rest/v1/places*', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(PLACE_ROWS) }),
  );
  await page.addInitScript({ content: stubSource() });

  await page.goto(BASE_URL, { waitUntil: 'networkidle' });
  await markMapArea(page);

  await page.waitForSelector('.category-filter__chip');
  await shoot(page, '01-map');

  /*
   * 필터 바를 끝까지 민 모습.
   *
   * 양 끝 페이드는 스크롤 위치를 읽지 않습니다 -- 페이드 폭을 좌우 여백과
   * 같게 둬서, 맨 끝에서는 그 여백이 페이드 자리에 들어오고 마지막 칩은
   * 온전히 남는다는 계산 위에 서 있습니다. 그 계산이 맞는지는 실제로
   * 밀어보지 않으면 알 수 없고, 틀리면 마지막 칩이 늘 흐린 채로 남습니다.
   */
  await page.evaluate(() => {
    const list = document.querySelector('.category-filter__list');
    if (list) list.scrollLeft = list.scrollWidth;
  });
  await shoot(page, '01-map-filter-end');
  await page.evaluate(() => {
    const list = document.querySelector('.category-filter__list');
    if (list) list.scrollLeft = 0;
  });

  /*
   * ---- 속성 필터 ----
   *
   * 분류를 고르면 그 아래 칩 줄이 하나 더 생깁니다. 여기서 보는 것은
   * 칩 모양이 아니라 **띠가 두꺼워지면서 아무것도 안 어긋나는가**입니다.
   * 등록 버튼이 --filter-bar-h를 따라 올라가야 하는데, 그 값이 어디에
   * 선언됐느냐에 따라 안 따라오는 일이 실제로 있었습니다(:root에 두면
   * --attr-row-h가 0px인 채로 굳습니다). 계산으로는 안 보입니다.
   */
  await page.getByRole('button', { name: '카페' }).click();
  await page.waitForSelector('.attribute-filter__chip');
  await shoot(page, '01f-map-attr-chips');

  /*
   * 칩을 켠 뒤. 세 상태가 한 화면에 있습니다.
   *
   * 카페 장소에 groupTable은 있고 airConditioning은 없어서, 「단체모임
   * 가능」은 켤 수 있고 「에어컨」은 0건입니다. **고른 칩과 0건 칩이
   * 나란히 서는 것이 요점입니다** -- 목업에서 이 둘을 회색 두 단계로만
   * 갈랐더니 실내에서도 구별이 안 됐습니다. 체크 표시가 실제로 그 일을
   * 하는지는 여기서만 보입니다.
   *
   * 켤 때 아무 말도 안 뜨는 것도 함께 봅니다. 지도 위가 조용한 것이
   * 지금의 정한 모양입니다.
   */
  await page.getByRole('button', { name: /단체모임/ }).click();
  await page.waitForSelector('.attribute-filter__chip[aria-pressed="true"]');
  await shoot(page, '01g-map-attr-on');

  /*
   * 제일 좁은 폰에서.
   *
   * 이 줄은 가로 스크롤을 안 하기로 했습니다. 넘치면 미는 것이 아니라
   * 그냥 잘립니다 -- 배울 수 없는 줄에서 반쯤 잘린 칩은 목록이 아니라
   * 고장으로 읽힙니다. 단위 테스트의 폭 예산은 글자 수로 어림한 것이라,
   * 실제로 들어가는지는 375px에서 눈으로 봐야 압니다.
   */
  await page.setViewportSize(VIEWPORT_NARROW);
  await shoot(page, '01h-map-attr-375');
  await page.setViewportSize(VIEWPORT);
  await page.getByRole('button', { name: /단체모임/ }).click();
  await page.getByRole('button', { name: '카페' }).click();

  /*
   * 걸릴 곳이 하나도 없을 때.
   *
   * 실내놀이터에서 물어보는 칩은 에어컨 하나인데 그 장소는 「없음」이라
   * 「에어컨 0」만 남습니다. 한때 이럴 때 줄을 통째로 걷었는데, 다른
   * 분류에는 다 있던 줄이 여기서만 없어서 고장으로 읽혔습니다.
   *
   * **못 누르는 칩만 있는 줄이 정상인 상태**라 그림이 필요합니다.
   * 이 그림이 없으면 다음에 누가 다시 「빈 줄이 뜨는 버그」로 읽고
   * 되돌립니다 -- 한 번 그렇게 되돌렸던 자리입니다.
   */
  await page.getByRole('button', { name: '실내놀이터' }).click();
  await page.waitForSelector('.attribute-filter__chip[aria-disabled="true"]');
  await shoot(page, '01i-map-attr-none');
  await page.getByRole('button', { name: '실내놀이터' }).click();

  /*
   * 걸러낸 결과가 없을 때.
   *
   * 여기 장소는 카페와 공원 둘뿐이라 도서관을 누르면 지도가 텅 빕니다.
   * 새로 만든 카테고리는 반드시 이 상태로 시작하므로, 그때 화면이 어떤
   * 모양인지가 카테고리를 늘릴 때마다 실제로 보게 되는 화면입니다.
   */
  await page.getByRole('button', { name: '도서관' }).click();
  await page.waitForSelector('.app__empty');
  await shoot(page, '01b-map-filter-empty');
  await page.getByRole('button', { name: '도서관' }).click();

  /*
   * 목록을 통째로 못 받았을 때.
   *
   * 바로 위 그림과 나란히 봐야 하는 화면입니다. 둘 다 지도가 비어 있지만
   * 하나는 칩을 다시 누르라는 말이고 하나는 다시 열어보라는 말이라,
   * 같은 모양으로 보이면 안 됩니다.
   *
   * 찍고 나서 반드시 원래대로 돌려놓고 다시 불러옵니다. 목록이 없으면
   * 핀도 시트도 없어서, 안 되돌리면 이후 그림이 전부 빈 지도가 됩니다.
   */
  const failPlaces = (route: Route) =>
    route.fulfill({ status: 500, contentType: 'application/json', body: '{}' });
  await page.route('**/rest/v1/places*', failPlaces);
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForSelector('.app__retry');
  await shoot(page, '01c-map-load-failed');
  await page.unroute('**/rest/v1/places*', failPlaces);
  await page.reload({ waitUntil: 'networkidle' });
  await markMapArea(page);
  await page.waitForSelector('.category-filter__chip');

  /*
   * 링크를 받고 바로 들어온 화면.
   *
   * 단위 테스트로는 여기까지 못 옵니다 -- jsdom에는 진짜 주소 이동이 없어서
   * 「서버가 이 경로에 index.html을 주는가」와 「그 화면이 시트가 열린 채로
   * 그려지는가」를 둘 다 못 봅니다. 링크를 받은 사람이 실제로 보는 첫 화면이라
   * 한 장 남깁니다.
   */
  await page.goto(`${BASE_URL}/place/scenery`, { waitUntil: 'networkidle' });
  await page.waitForSelector('.place-sheet');
  await shoot(page, '01d-map-shared-link');

  /*
   * 죽은 링크로 들어온 화면.
   *
   * 승인이 취소됐거나 폐업으로 내려갔거나 메신저에서 주소가 잘린 경우입니다.
   * 바로 위 그림과 나란히 봐야 합니다 -- 같은 주소 모양으로 들어왔는데
   * 한쪽은 시트가 열리고 한쪽은 안 열립니다. 안 열리는 쪽에 아무 말도 없으면
   * 링크를 받은 사람은 자기가 무엇을 놓쳤는지 모릅니다.
   */
  await page.goto(`${BASE_URL}/place/사라진-장소`, { waitUntil: 'networkidle' });
  await page.waitForSelector('.app__empty--notice');
  await shoot(page, '01e-map-link-missing');

  /*
   * 좁은 폰에서 본 액션 줄.
   *
   * 링크로 바로 여는 김에 제일 좁은 폭도 함께 봅니다. 여기서 보는 것은
   * 시트 내용이 아니라 **맨 아래 두 버튼의 글자가 한 줄에 들어가는가**
   * 하나입니다.
   */
  await page.setViewportSize(VIEWPORT_NARROW);
  await page.goto(`${BASE_URL}/place/scenery`, { waitUntil: 'networkidle' });
  await page.waitForSelector('.place-sheet__actions');
  await shoot(page, '02c-sheet-375');
  await page.setViewportSize(VIEWPORT);

  await page.goto(BASE_URL, { waitUntil: 'networkidle' });
  await markMapArea(page);
  await page.waitForSelector('.category-filter__chip');

  await openSheet(page, 'Scenery Cafe');
  await shoot(page, '02-sheet');

  /*
   * 공유를 눌러 주소를 복사한 뒤.
   *
   * 폰에서는 대개 OS 공유 시트가 뜨고 우리는 아무 말도 하지 않습니다.
   * 그림으로 볼 수 있는 것은 시트가 없는 쪽(데스크톱과 일부 웹뷰)이고,
   * 그쪽은 복사 말고는 일어난 일을 알 방법이 없어서 이 한 줄이 전부입니다.
   *
   * 애니메이션을 잠깐 멈춥니다 -- 이 줄의 끝 상태가 opacity 0이라
   * 그대로 찍으면 빈 화면이 남습니다.
   */
  const held = await page.addStyleTag({ content: '.app__toast { animation: none !important }' });
  await page.getByRole('button', { name: '공유' }).click();
  await page.waitForSelector('.app__toast');
  await shoot(page, '02d-sheet-copied');
  await held.evaluate((tag: Element) => tag.remove());
  await page.waitForSelector('.app__toast', { state: 'detached', timeout: 8000 });

  /*
   * 자판을 한 번 쓴 뒤에 연 시트.
   *
   * 시트는 tabIndex=-1이고 열릴 때 스스로 focus()를 받습니다. 그 순간
   * 전역 `:where(a, button, [tabindex]):focus-visible` 규칙이 걸려
   * --focus-ring을 그립니다. 링은 요소의 테두리 상자를 그대로 두르는데
   * 시트는 좌우와 아래가 화면 밖이라 **위쪽 5px만 남습니다** -- 손잡이
   * 자리에 굵은 검은 줄로요.
   *
   * 마우스나 손가락만 쓰면 이 장면이 안 나옵니다. 브라우저가 마지막 입력
   * 수단을 보고 :focus-visible을 붙일지 정하기 때문입니다. 그래서 Tab을
   * 한 번 눌러 그 조건을 만들어 둡니다.
   *
   * 폰에서는 아무것도 안 눌러도 첫 시트에서 그냥 보였습니다. 사파리는
   * 방금 불러온 페이지의 입력 수단을 아직 모르기 때문이고, 지도를 한 번
   * 움직이면 그때부터 「손가락」으로 정해져서 사라집니다. 픽스처가 이걸
   * 못 잡아서 배포를 두 번 왕복했습니다.
   */
  await page.keyboard.press('Tab');
  await openSheet(page, 'Scenery Cafe');
  await shoot(page, '02b-sheet-focus');

  /*
   * 시트를 속성 격자까지 내려서 한 장 더.
   *
   * 첫 화면은 링크 카드에서 끝나 묶음이 하나도 안 보입니다. 그런데 이
   * 화면에서 실제로 읽히는 정보는 대부분 그 아래에 있습니다 -- 항목
   * 이름과 짧은 답이 두 칸 격자에서 어떻게 줄바꿈되는지, 묶음 제목이
   * 어디서 갈리는지가 여기서만 보입니다.
   *
   * 「유모차 반입」과 「유모차 여러 대」가 나란히 서는 자리이기도 합니다.
   * 뒤엣것의 이름은 시트가 묶음의 질문을 안 그린다는 사실을 메우려고
   * 고른 것이라, 둘이 붙어 있는 모습이 그 판단의 근거입니다.
   */
  await page.evaluate(() => {
    // 스크롤 상자는 시트 자신입니다. 안쪽에 따로 있지 않습니다.
    document.querySelector('.place-sheet')?.scrollTo(0, 99_999);
  });
  await shoot(page, '02a-sheet-attributes');

  /*
   * 두 번째 장소도 엽니다.
   *
   * 카테고리마다 뜨는 묶음이 다릅니다. 카페에는 '놀거리'가 통째로 없고
   * 공원에는 '들어가는 길'이 없습니다. 한 장만 찍으면 그 카테고리에서
   * 안 그려지는 묶음은 아무도 눈으로 못 봅니다.
   */
  await openSheet(page, 'London Fields Playground');
  await shoot(page, '04-sheet-park');

  /*
   * 실내놀이터 시트. 새 카테고리의 속성 셋이 어떻게 읽히는지 봅니다.
   *
   * 선택지가 긴 편이라(「아기용 얕은 풀 따로 있음」) 짧은 말로 줄여
   * 그리는데, 그 줄임이 실제로 칸 안에 맞는지는 여기서만 보입니다.
   */
  await openSheet(page, 'Britannia Leisure Centre');
  await shoot(page, '04b-sheet-indoorplay');

  /*
   * 아이 극장 시트. 「클래스·공연」이 공연을 받은 첫 그림입니다.
   *
   * 보려는 것이 셋입니다. 긴 영문 이름(`Little Angel Theatre`)에서 머리가
   * 몇 줄이 되는지, 「놀거리」가 통째로 빠진 자리가 허전해 보이는지,
   * 「예약 필수」가 맨 위에서 실제로 눈에 걸리는지.
   */
  await openSheet(page, 'Little Angel Theatre');
  await shoot(page, '04c-sheet-class');

  /*
   * 같은 시트를 끝까지 내려서 한 장 더.
   *
   * 첫 화면은 「알아둘 점」 제목에서 잘립니다. 「예약 필수」가 거기 들어
   * 있는데, 그 한 줄이 이 카테고리에서 「핀은 있는데 오늘은 못 간다」를
   * 막는 장치라 실제로 몇 번째 줄에 있는지가 확인 대상입니다.
   */
  await page.evaluate(() => {
    document.querySelector('.place-sheet')?.scrollTo(0, 99_999);
  });
  await shoot(page, '04d-sheet-class-plan');

  /*
   * 후기 탭도 찍습니다.
   *
   * 기본 탭이 정보라, 이것만 두면 후기 쪽은 아무도 눈으로 못 봅니다.
   * 지금은 후기가 없어서 빈 자리만 나오는데 그게 이 화면의 핵심입니다 —
   * 카테고리마다 다른 예시 문구가 실제로 어떻게 읽히는지가 여기서 드러납니다.
   */
  await page.getByRole('tab', { name: /방문 후기/ }).click();
  await shoot(page, '08-sheet-reviews');

  // 카페에는 후기를 달지 않았습니다. 빈 자리와 카테고리별 안내 문구는
  // 그쪽에서만 볼 수 있습니다.
  await openSheet(page, 'Scenery Cafe');
  await page.getByRole('tab', { name: /방문 후기/ }).click();
  await shoot(page, '09-sheet-reviews-empty');

  /*
   * 후기를 기다리는 동안의 모습.
   *
   * 여기서 보는 것은 글자가 아니라 **높이**입니다. 예전에는 불러오는 동안
   * 아무것도 안 그려서 시트가 머리만 남기고 접혔다가 다시 펴졌습니다.
   * 250px이 사라졌다 돌아오는 그 순간이 "탭이 깜빡인다"의 정체였고,
   * 시트가 접힐 때마다 지도까지 따라 움직였습니다.
   *
   * 잰 값을 그림으로 굳혀둡니다. 이 그림의 시트가 09번보다 눈에 띄게
   * 짧아지면 자리를 지키는 규칙이 깨진 것입니다.
   */
  await captureReviewsLoading(page);

  /*
   * 후기 쓰기 폼.
   *
   * 빈 후기 자리에서 이어집니다. 카페 화면에 그대로 있으므로 예시 문장도
   * 카페 것이 뜹니다 — 카테고리별 문구가 실제로 갈리는지 여기서 보입니다.
   */
  await page.getByRole('button', { name: '첫 후기 쓰기' }).click();
  await page.waitForSelector('.review-form');
  await shoot(page, '10-review-form');

  await page.getByRole('textbox').fill('유모차 끌고 들어가는 문이 좁아요. 접어서 들고 가면 돼요.');
  await shoot(page, '11-review-form-filled');

  /*
   * 보낸 뒤 뜨는 한 줄. 지금까지 그림이 한 장도 없었습니다.
   *
   * 이 줄은 **시트가 열린 채로** 뜹니다 -- 폼만 닫히고 시트는 남습니다.
   * 그런데 오랫동안 화면 맨 위에 떴습니다(필터 바 높이를 위쪽에 더하고
   * 있었는데 필터 바는 아래에 있습니다). 누른 자리에서 500px 떨어진
   * 곳이었고, 그림이 없어서 아무도 못 봤습니다.
   *
   * 애니메이션을 꺼야 찍힙니다. shoot이 animations: 'disabled'로 찍는데
   * 이 줄의 애니메이션은 끝이 opacity 0이라, 그대로 두면 빈 화면이 남습니다.
   * 4초 뒤 사라지는 것이 이 요소의 정상 동작이라 그렇습니다.
   */
  await page.route('**/api/reviews', (route) =>
    route.fulfill({ status: 201, contentType: 'application/json', body: '{"ok":true}' }),
  );
  const freeze = await page.addStyleTag({ content: '.app__toast { animation: none !important }' });
  await page.getByRole('button', { name: '보내기' }).click();
  await page.waitForSelector('.app__toast');
  await shoot(page, '11b-review-sent');

  /*
   * 되돌려 놓고 사라질 때까지 기다립니다. 안 그러면 이 한 줄이 다음
   * 그림들에 계속 얹혀 있습니다.
   */
  await freeze.evaluate((tag: Element) => tag.remove());
  await page.waitForSelector('.app__toast', { state: 'detached', timeout: 8000 });

  await captureEditForm(page);
  await capturePins(page);
  await captureSubmitFlow(context, page);
  await captureBootVeil(context);
  await capturePrivacy(context);
  await captureAdminQueue(context);

  await browser.close();
}

/*
 * 승인 줄에 서 있는 제출 둘.
 *
 * 우편번호 대조 결과가 서로 다릅니다. 이 화면의 분기가 거기 있는데,
 * 어긋난 쪽만 그림으로 두면 통과한 쪽이 실제로 조용한지 아무도 못 봅니다 --
 * 관리자는 그 침묵을 "기계가 확인했다"로 읽으므로, 침묵의 모양이 곧
 * 이 화면의 약속입니다.
 *
 * 서버가 이미 화면이 쓰는 모양으로 바꿔서 보냅니다. 그래서 여기만
 * camelCase입니다 -- PLACE_ROWS와 달리 이건 데이터베이스 행이 아닙니다.
 *
 * 등록 시각을 지금에서 빼서 만듭니다. 고정 시각으로 적으면 "3시간 전"이
 * 실행할 때마다 자라서, 어제 그림과 오늘 그림을 나란히 놓고 비교할 수가
 * 없습니다.
 */
const QUEUE_RECORDS = [
  {
    id: 'garden-room',
    schemaVersion: 1,
    name: 'The Garden Room at Middle Temple',
    address: 'Middle Temple Ln, Temple, London EC4Y 9BT, UK',
    location: { lat: 51.5008, lng: -0.1109 },
    /*
     * 핀은 램버스(SE1)에 찍혔는데 적은 주소는 템플(EC4Y)입니다.
     *
     * 실제로 있었던 어긋남입니다. 강 하나 차이라 지도만 봐서는 그럴듯해
     * 보이고, 우편번호 앞자리를 나란히 놓아야 드러납니다.
     */
    geocodedAddress: 'Belvedere Rd, London SE1 7GQ, UK',
    categorySlug: 'cafe',
    summary:
      '카페 내부에 에어컨이 있고 테이블 공간이 넓어요. 야외 정원이 있어서 아이들이 돌아다녀도 괜찮아요.',
    attributes: {
      strollerIndoor: 'welcome',
      groupTable: 'roomy',
      changingTable: true,
      airConditioning: true,
      kidsMenu: false,
      noiseTolerance: 'moderate',
    },
    tags: [],
    photos: [],
    status: 'pending',
    createdAt: new Date(Date.now() - 3 * 3_600_000).toISOString(),
    updatedAt: new Date(Date.now() - 3 * 3_600_000).toISOString(),
  },
  {
    /*
     * 대조가 통과하고 채운 것도 적은 제출.
     *
     * 시설 정보를 일부러 둘만 채웠습니다. "8개 중 2개"가 화면에서 어떻게
     * 읽히는지가 이 카드의 확인 대상입니다 -- 거절 사유 중 하나가 「정보가
     * 부족함」이라, 분모와 분자가 판단의 재료입니다.
     */
    id: 'toconoco',
    schemaVersion: 1,
    name: 'Toconoco',
    address: '28 Hertford Rd, London N1 5QT, UK',
    location: { lat: 51.5391, lng: -0.0778 },
    geocodedAddress: '28 Hertford Rd, London N1 5QT, UK',
    categorySlug: 'cafe',
    summary: '일본식 가정식 카페인데 아이 그릇을 따로 줘요. 안쪽에 앉으면 유모차를 세워둘 수 있어요.',
    attributes: { strollerIndoor: 'folded', changingTable: false },
    tags: [],
    photos: [],
    status: 'pending',
    createdAt: new Date(Date.now() - 26 * 3_600_000).toISOString(),
    updatedAt: new Date(Date.now() - 26 * 3_600_000).toISOString(),
  },
];

/**
 * 승인 화면. 지금까지 그림이 한 장도 없던 자리입니다.
 *
 * 이 화면은 소파에서 한 손으로 훑는 것을 전제로 만들어졌는데, 그 전제가
 * 지켜지는지 — 판정 버튼이 엄지에 닿는 자리에 있고 그 위 내용이 잘리지
 * 않는지 — 는 실제로 그려봐야 압니다. jsdom에는 높이가 없습니다.
 *
 * 새 탭에서 엽니다. 앞 촬영들이 지도 화면에 상태를 잔뜩 쌓아둔 채 끝나서,
 * 여기서 주소를 옮기면 그게 전부 날아가 순서에 묶입니다.
 */
async function captureAdminQueue(context: BrowserContext) {
  const page = await context.newPage();

  /*
   * 로그인을 통과시킵니다.
   *
   * 저장된 갱신용 토큰이 있으면 화면이 그것으로 다시 들어갑니다. 그 요청을
   * 가로채 세션을 하나 만들어 줍니다 -- 확인하려는 것은 로그인이 아니라
   * 그 뒤의 판정 화면입니다.
   */
  await page.addInitScript(() =>
    localStorage.setItem('london-playtime.admin-refresh', 'screenshot-stub'),
  );
  await page.route('**/auth/v1/token*', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        access_token: 'screenshot-stub',
        refresh_token: 'screenshot-stub',
        user: { email: 'admin@example.com' },
      }),
    }),
  );

  // 다른 줄은 비워 둡니다. 여기서 보는 것은 장소 줄입니다.
  await page.route('**/api/admin/reviews*', (route) => json(route, { reviews: [] }));
  await page.route('**/api/admin/edits*', (route) => json(route, { edits: [] }));
  await page.route('**/api/admin/queue*', (route) =>
    json(route, {
      places: new URL(route.request().url()).searchParams.get('status') === 'pending'
        ? QUEUE_RECORDS
        : [],
    }),
  );

  await page.goto(`${BASE_URL}/admin`, { waitUntil: 'networkidle' });
  await page.waitForSelector('.review-card');
  await shoot(page, '20-admin-queue-mismatch');

  await captureAdminEdit(page);

  /*
   * 「나중에」로 다음 카드를 봅니다.
   *
   * 이 버튼은 데이터베이스를 건드리지 않고 줄 뒤로 보냅니다. 승인이나
   * 거절로 넘기면 이 그림을 찍을 때마다 판정 요청이 나가고, 그러면
   * 촬영 순서가 목의 응답에 묶입니다.
   */
  await page.getByRole('button', { name: '나중에' }).click();
  await page.waitForSelector('text=Toconoco');
  await shoot(page, '20a-admin-queue-match');

  /*
   * 거절 사유를 고르는 화면.
   *
   * 되돌릴 수 없는 쪽으로 가는 유일한 길인데 그림이 없었습니다. 여기서
   * 보는 것은 알약 셋이 402px에서 한 줄에 들어가는지, 그리고 「취소」가
   * 바로 앞 화면의 「승인」과 같은 자리에 오는지입니다 -- 위치 기억으로
   * 누르는 상황에서 그 겹침이 이 화면의 안전장치입니다.
   */
  await page.getByRole('button', { name: '거절' }).click();
  await page.waitForSelector('.review-card__reasons');
  await shoot(page, '20b-admin-reject');

  await page.close();
}

/**
 * 승인 화면에서 고치는 중.
 *
 * 카드가 판정 화면과 통째로 갈아 끼워지는 자리라, 두 화면이 각각 한 장씩
 * 있어야 합니다. 여기서 보는 것은 세 가지입니다 -- 칸 셋이 하단 버튼을
 * 화면 밖으로 밀어내지 않는지, 「핀 자리」가 주소 칸 바로 아래 붙어 눈이
 * 두 줄을 오갈 수 있는지, 그리고 「저장」이 승인과 다르게 생겼는지.
 *
 * 마지막 것이 특히 그림으로만 보입니다. 저장은 판정이 아니라서 채움도
 * 테두리도 빌리지 않기로 했는데, 그 결정이 지켜졌는지 테스트는 색을
 * 보지 않습니다.
 */
async function captureAdminEdit(page: Page) {
  await page.getByRole('button', { name: '고치기' }).click();
  await page.waitForSelector('.review-card__input');
  await shoot(page, '20c-admin-edit');

  /*
   * 검사에 걸린 칸.
   *
   * 이 화면의 또 다른 분기입니다. 오류 글이 칸과 칸 사이에 끼어들면서
   * 아래 것들을 밀어내는데, 얼마나 밀리는지는 그려봐야 압니다.
   */
  await page.getByLabel('장소 이름').fill('');
  await page.getByRole('button', { name: '저장' }).click();
  await page.waitForSelector('[aria-invalid="true"]');
  await shoot(page, '20d-admin-edit-error');
  await page.getByLabel('장소 이름').fill('The Garden Room at Middle Temple');

  /*
   * 핀을 다시 찾은 결과.
   *
   * 구글이 실제로 답한 적 없는 화면입니다. 여기서 보는 것은 찾은 이름과
   * 주소가 든 상자가 위아래 칸을 얼마나 밀어내는지, 그리고 「이 자리로
   * 핀 옮기기」가 하단 판정 줄과 헷갈리지 않는 크기인지입니다.
   */
  await page.route('https://places.googleapis.com/**', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        places: [
          {
            displayName: { text: 'The Garden Room at Middle Temple' },
            formattedAddress: 'Middle Temple Ln, London EC4Y 9BT, UK',
            location: { latitude: 51.5122, longitude: -0.1109 },
          },
        ],
      }),
    }),
  );
  await page.getByRole('button', { name: '이름과 주소로 핀 다시 찾기' }).click();
  await page.waitForSelector('.review-card__found');
  await shoot(page, '20e-admin-edit-found');

  /*
   * 옮기기로 정한 뒤.
   *
   * 아직 저장 전이라는 말이 한 줄에 안 들어가고, 그 줄이 「핀 자리」가
   * 사라진 자리에 들어섭니다. 두 문단이 자리를 주고받는 셈이라 그림이
   * 없으면 어느 쪽도 확인할 수 없습니다.
   */
  await page.getByRole('button', { name: '이 자리로 핀 옮기기' }).click();
  await page.waitForSelector('.review-card__moved');
  await shoot(page, '20f-admin-edit-moved');

  // 판정 화면으로 되돌립니다. 다음 촬영이 「나중에」를 눌러야 합니다.
  await page.getByRole('button', { name: '그만두기' }).click();
  await page.waitForSelector('.review-card__actions button:has-text("승인")');
}

function json(route: { fulfill: (options: Record<string, unknown>) => void }, body: unknown) {
  route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
}

/**
 * 개인정보처리방침.
 *
 * 이 앱에서 유일하게 「끝까지 읽는」 화면이라 다른 것들과 확인할 것이
 * 다릅니다. 한 화면에 들어가는지가 아니라 **글줄이 읽히는지**입니다 --
 * 줄 간격, 제목 사이 간격, 그리고 표가 402px에서 옆으로 넘치지 않는지요.
 *
 * 그래서 전체 페이지로 찍습니다. 첫 화면만 찍으면 정작 넘칠 만한 것(표)이
 * 그림 밖에 있습니다.
 *
 * 새 탭에서 엽니다. 앞 촬영들이 지도 화면에 상태를 잔뜩 쌓아둔 채 끝나는데,
 * 여기서 주소를 옮기면 그게 전부 날아가서 순서에 묶이게 됩니다.
 */
/**
 * 첫 화면 가림막.
 *
 * 장소 요청을 붙잡아 둡니다. 가림막은 지도와 장소가 **둘 다** 됐을 때만
 * 걷히므로, 하나를 안 주면 그 구간에 화면이 멈춰 섭니다. 느린 회선에서
 * 실제로 오래 보이는 그림입니다.
 *
 * ---- 애니메이션을 손으로 세우는 이유 ----
 *
 * shoot이 `animations: 'disabled'`로 찍는데, 그건 끝이 있는 애니메이션만
 * 끝으로 보내고 **무한 반복은 처음 상태로 되돌립니다.** 핀 머리 넷은
 * 처음 상태가 전부 opacity 0이라, 그대로 찍으면 알약에 그림이 하나도
 * 없는 그림이 남습니다. 그래서 첫 머리만 켜서 고정합니다.
 *
 * 어느 머리를 켜든 그림은 같은 값입니다. 넷이 서로 자리를 바꿀 뿐이라
 * 한 장이면 이 화면을 다 말합니다.
 */
async function captureBootVeil(context: BrowserContext) {
  const page = await context.newPage();
  // 아무것도 하지 않는 처리기입니다. 요청이 응답 없이 매달립니다.
  await page.route('**/rest/v1/places*', () => {});
  await page.addInitScript({ content: stubSource() });

  await page.goto(BASE_URL);
  await page.waitForSelector('.veil__pill');
  await page.addStyleTag({
    content: `
      .veil__pill { animation: none !important; opacity: 1 !important; }
      .veil__glyph { animation: none !important; opacity: 0 !important; }
      .veil__glyph:nth-child(1) { opacity: 1 !important; transform: none !important; }
    `,
  });

  await shoot(page, '01j-map-booting');
  await page.close();
}

async function capturePrivacy(context: BrowserContext) {
  const page = await context.newPage();
  await page.goto(`${BASE_URL}/privacy`);
  await page.waitForSelector('.privacy');
  await shoot(page, '13-privacy', true);
  await page.close();
}

/**
 * 후기를 기다리는 동안의 시트.
 *
 * 후기 요청을 붙잡아 두고 찍습니다. 확인하는 것은 글자가 아니라 시트
 * 높이입니다 -- 09번보다 눈에 띄게 짧으면 자리를 지키는 규칙이 깨진 것입니다.
 *
 * 탭을 정보로 갔다가 다시 후기로 오면 패널이 key로 새로 마운트되어
 * 요청이 다시 나갑니다. 그 요청이 이번에는 돌아오지 않습니다.
 */
async function captureReviewsLoading(page: Page) {
  // 아무것도 하지 않는 처리기입니다. 요청이 응답 없이 매달립니다.
  const hold = () => {};
  await page.route('**/rest/v1/place_reviews*', hold);

  /*
   * 다른 장소로 옮깁니다.
   *
   * 후기는 시트를 여는 순간부터 받아둡니다. 그래서 같은 장소에서 탭만
   * 넘기면 이미 와 있어서 이 모양이 아예 안 나옵니다 -- 실제로 한 번
   * 빈 자리 화면이 찍혔습니다. 장소가 바뀌어야 새로 받고, 그 요청이
   * 위에서 붙잡혀 있습니다.
   */
  await openSheet(page, 'London Fields Playground');
  await page.getByRole('tab', { name: /방문 후기/ }).click();
  await page.waitForSelector('.reviews--loading');
  await shoot(page, '09b-sheet-reviews-loading');

  /*
   * 원래대로 돌려놓습니다. 다음 촬영이 "첫 후기 쓰기"를 눌러야 하는데,
   * 그 버튼은 후기가 도착해야 나타납니다.
   */
  await page.unroute('**/rest/v1/place_reviews*', hold);
  await openSheet(page, 'Scenery Cafe');
  await page.getByRole('tab', { name: /방문 후기/ }).click();
  await page.waitForSelector('.reviews__empty-cta');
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
      /*
       * 좌표와 주소가 같은 곳을 가리켜야 합니다.
       *
       * 여기 51.5296,-0.0553이 들어 있었습니다. 이름은 Dishoom Covent
       * Garden인데 그 좌표는 5.3km 떨어진 해크니입니다. 확인 화면 픽스처가
       * 몇 세션 동안 "정상"이라는 이름으로 어긋난 데이터를 싣고 있었고,
       * 아무도 눈치채지 못했습니다. 마침 실제 제출에서 같은 종류의 어긋남이
       * 일어났는데, 그 모양을 우리 그림이 이미 갖고 있었던 셈입니다.
       */
      location: { lat: 51.5128, lng: -0.1274 },
      address: '12 Upper St Martins Lane, London WC2H 9FB',
      name: 'Dishoom Covent Garden',
      categorySlug: 'restaurant',
      summary: '유모차를 끌고 들어가도 자리를 옮겨주고, 아이 의자가 넉넉해요.',
      attributes: {},
    }),
  );
  /*
   * reload가 아니라 goto입니다.
   *
   * 시트를 열면 주소가 `/place/<id>`가 됩니다. 여기까지 오는 동안 시트를
   * 여러 번 열었으므로 reload는 마지막으로 본 장소로 돌아가고, 그러면
   * 시트가 열린 채로 시작해서 「장소 등록」 버튼이 가려집니다
   * (시트가 열려 있으면 App이 그 버튼을 안 그립니다).
   */
  await page.goto(BASE_URL, { waitUntil: 'networkidle' });
  await markMapArea(page);

  await page.getByRole('button', { name: '장소 등록' }).click();
  await page.waitForSelector('.basics-step');
  await page.getByLabel('장소 이름').fill('Dishoom Covent Garden');
  await page.getByLabel('주소 또는 우편번호').fill('12 Upper St Martins Lane, WC2H 9FB');
  await page.getByRole('radio', { name: /레스토랑/ }).click();
  await page
    .getByLabel('왜 좋았나요')
    .fill('유모차를 끌고 들어가도 자리를 옮겨주고, 아이 의자가 넉넉해요.');
  /*
   * 맨 위로 되돌린 뒤 찍습니다.
   *
   * 칸을 채우면 그 칸으로 스크롤이 따라가서, 아무 조치 없이 찍으면 늘
   * 화면 아래쪽만 남습니다. 그런데 이 단계에서 확인해야 하는 것은 정확히
   * "스크롤하기 전에 무엇이 보이는가"입니다. 지도가 첫 화면에 들어왔는지가
   * 이 화면의 성패라서요.
   */
  await page.evaluate(() => document.querySelector('.submit-flow__body')?.scrollTo(0, 0));
  await shoot(page, '05-submit-basics');

  /*
   * 주소를 손으로 적은 뒤 핀을 안 맞춘 채 넘어가려는 순간.
   *
   * 위에서 주소 칸을 직접 채웠으므로 지금이 정확히 그 상태입니다. 실제
   * 사용자가 여기 있었습니다 -- 주소는 Middle Temple Ln인데 핀은 Hyde Park
   * Corner에 있었고, 그대로 넘어갔습니다.
   *
   * 이 화면에는 그 대조 안내와 「이 주소로 찾기」가 함께 서 있습니다. 둘 다
   * 주소 칸 아래에 얹히는 것이라, 눌리지 않는 자리로 밀려나거나 지도를
   * 화면 밖으로 밀어내지 않는지가 여기서만 보입니다.
   */
  await page.getByRole('button', { name: '다음' }).click();
  await page.waitForSelector('text=주소와 지도 상 핀 위치가');
  await shoot(page, '05a-submit-pin-mismatch');

  /*
   * 「장소 이름으로 구글에서 찾기」를 실제로 눌러봅니다.
   *
   * 이 화면의 분기 중 그림이 있는 것이 하나도 없었습니다. 그래서 결과 줄이
   * 스크롤 영역 바닥 밖에 그려지는 것을 아무도 못 봤고, 엉뚱한 주소가 그대로
   * 등록돼 길찾기가 다른 지점을 열었습니다. 이 줄이 이 화면의 유일한 검증
   * 장치인데 실제로는 없는 것과 같은 자리에 있었습니다.
   */
  await page.route('https://places.googleapis.com/**', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        places: [
          {
            displayName: { text: 'Dishoom Covent Garden' },
            formattedAddress: '12 Upper St Martins Ln, London WC2H 9FB, UK',
            location: { latitude: 51.5128, longitude: -0.1274 },
          },
        ],
      }),
    }),
  );
  await page.getByRole('button', { name: '장소 이름으로 구글에서 찾기' }).click();
  await page.waitForSelector('.location-step__found');
  await page.evaluate(() => document.querySelector('.submit-flow__body')?.scrollTo(0, 0));
  await shoot(page, '05b-submit-found');

  await page.getByRole('button', { name: '다음' }).click();
  await page.waitForSelector('.attr-step');
  await shoot(page, '06-submit-attributes');

  await captureAttributeError(page);

  await page.getByRole('button', { name: '다음' }).click();
  await page.waitForSelector('.review-step');
  await shoot(page, '07-submit-review');

  await page.route('**/api/places', (route) =>
    route.fulfill({ status: 201, contentType: 'application/json', body: '{"ok":true}' }),
  );
  await page.getByRole('button', { name: '보내기' }).click();
  await page.waitForSelector('.submit-flow__done');
  await shoot(page, '08-submit-done');

  await context.clearCookies();
}

/**
 * 속성 칸이 막고 있을 때.
 *
 * 이 화면의 분기는 세 자리에 걸쳐 있습니다 -- 칸의 붉은 테두리, 칸 아래
 * 붉은 글씨, 그리고 버튼 위 상자. 셋이 한 화면에 같이 서는데 서로 다르게
 * 생겨야 하고, 그 대비는 그려봐야 보입니다. 특히 칸 옆 글씨와 버튼 위
 * 상자가 같은 모양이면 화면에 경고가 둘 있는 것으로 읽힙니다.
 *
 * 접힌 자리가 펴지면서 폼이 길어지는 것도 여기서만 보입니다. 「머무는
 * 시간」은 레스토랑에 없으므로 뮤지엄으로 잠깐 바꿔서 찍습니다.
 */
async function captureAttributeError(page: Page) {
  await page.getByRole('button', { name: '이전' }).click();
  await page.waitForSelector('.basics-step');
  await page.getByRole('radio', { name: /뮤지엄/ }).click();
  await page.getByRole('button', { name: '다음' }).click();
  await page.waitForSelector('.attr-step');

  await page.getByRole('button', { name: /더 자세히 알려주기/ }).click();
  await page.getByLabel('머무는 시간').fill('3');
  /*
   * 적자마자는 아무 말도 없어야 합니다. 그 상태를 먼저 남깁니다 --
   * 「다음」을 누른 뒤에만 말한다는 규칙이 지켜지는지가 이 두 장의 차이로
   * 보입니다.
   */
  await shoot(page, '06a-submit-attr-typing');

  await page.getByRole('button', { name: '다음' }).click();
  await page.waitForSelector('.submit-flow__blocker');
  await page.evaluate(() => {
    document.querySelector('[aria-invalid="true"]')?.scrollIntoView({ block: 'center' });
  });
  await shoot(page, '06b-submit-attr-blocked');

  // 원래 자리로 되돌립니다. 다음 촬영이 레스토랑 확인 화면을 기대합니다.
  await page.getByLabel('머무는 시간').fill('');
  await page.getByRole('button', { name: '이전' }).click();
  await page.waitForSelector('.basics-step');
  await page.getByRole('radio', { name: /레스토랑/ }).click();
  await page.getByRole('button', { name: '다음' }).click();
  await page.waitForSelector('.attr-step');
}

interface MarkerStub {
  options: {
    title?: string;
    icon?: { url?: string; scaledSize?: { width: number; height: number } };
  };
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
 * 정정 폼. 핀 옮기기를 접은 상태와 편 상태를 둘 다 찍습니다.
 *
 * 화면에 분기를 넣으면 양쪽이 다 그림으로 있어야 합니다. 여기서 특히
 * 그런 이유는, 지도가 폼 한가운데에 끼어들면서 위아래 칸을 얼마나
 * 밀어내는지가 레이아웃 문제이기 때문입니다 -- 단위 테스트에는 높이가
 * 없어서 이걸 볼 수 있는 곳이 이 그림뿐입니다.
 */
async function captureEditForm(page: Page) {
  // 정정 링크는 정보 탭에 있습니다. 앞 촬영이 후기 탭에 두고 왔습니다.
  await page.getByRole('tab', { name: '정보' }).click();
  await page.getByRole('button', { name: '정보가 달라졌나요?' }).click();
  await page.waitForSelector('.edit-form');
  await shoot(page, '12-edit-form');

  await page.getByRole('button', { name: '핀이 엉뚱한 데 있어요' }).click();
  await page.waitForSelector('.edit-form__map');
  /*
   * 지도가 열린 자리로 스크롤합니다.
   *
   * 안 하면 화면 위쪽만 남아서 정작 이 그림이 확인하려는 것(지도가 위아래
   * 칸을 얼마나 밀어내는가)이 그림 밖에 있습니다.
   */
  await page.evaluate(() => {
    document.querySelector('.edit-form__map')?.scrollIntoView({ block: 'center' });
  });
  await shoot(page, '12b-edit-form-pin');

  await page.getByRole('button', { name: '그만두기' }).click();
}

/**
 * 핀 그림만 따로 모아 지도에서 만나는 바탕색들 위에 늘어놓습니다.
 * 지도를 띄울 수 없으니 핀이 배경에 묻히는지를 이 방법으로 확인합니다.
 */
async function capturePins(page: Page) {
  /*
   * 크기를 함께 꺼냅니다.
   *
   * 예전에는 주소만 꺼내 CSS로 전부 52px에 맞춰 그렸습니다. 그런데 선택된
   * 핀은 자연 높이가 65px이라, **이 그림이 선택 신호 넷 중 「크기」를
   * 감추고 있었습니다.** 하필 핀을 손볼 때 가장 보고 싶은 신호를요.
   * 실제 크기로 그려야 커진 것이 커 보입니다.
   */
  const icons = await page.evaluate(() => {
    const markers = (window as unknown as Record<string, MarkerStub[]>).__mapStubMarkers;
    return markers
      .map((marker) => marker.options.icon)
      .filter((icon): icon is NonNullable<MarkerStub['options']['icon']> => !!icon?.url)
      .map((icon) => ({
        url: icon.url as string,
        width: icon.scaledSize?.width ?? 44,
        height: icon.scaledSize?.height ?? 52,
      }));
  });

  /*
   * 같은 그림은 한 번만 그립니다.
   *
   * 스텁은 만들어진 마커를 전부 쌓아두고, 필터를 껐다 켜면 같은 장소의
   * 마커가 다시 만들어집니다. 그래서 장소 셋에 아이콘 아홉이 나왔고,
   * 한 줄 flex라 402px을 넘긴 뒤쪽이 통째로 잘렸습니다. 하필 잘린 자리에
   * 선택된 핀이 있어서, 크기 신호를 보려고 만든 그림이 다시 그 신호를
   * 감추고 있었습니다.
   */
  const unique = [...new Map(icons.map((icon) => [icon.url, icon])).values()];

  const backgrounds = [
    ['지도 바탕', '#f5f3f0'],
    ['공원', '#c8e6c9'],
    ['물', '#aadaff'],
  ];

  const rows = backgrounds
    .map(
      ([name, color]) =>
        `<section style="background:${color}"><h2>${name}</h2><div>` +
        unique
          .map(
            (icon) =>
              `<img src="${icon.url}" width="${icon.width}" height="${icon.height}" alt="">`,
          )
          .join('') +
        '</div></section>',
    )
    .join('');

  await page.setContent(
    `<style>
      body { margin:0; font: 13px system-ui; }
      section { padding: 16px 20px; }
      h2 { margin: 0 0 8px; font-size: 12px; opacity: .7; }
      /* 카테고리가 늘면 한 줄을 넘깁니다. 넘친 핀이 잘리면 안 봅니다. */
      div { display: flex; flex-wrap: wrap; align-items: flex-end; gap: 20px; }
      /* 크기를 강제하지 않습니다. 선택된 핀이 큰 것이 이 그림의 요점입니다. */
    </style>${rows}`,
  );
  await shoot(page, '03-pins', false);
}

/**
 * 핀을 눌러 상세 시트를 엽니다. 이미 열려 있으면 닫고 다시 엽니다.
 *
 * **시트에 그 장소가 들어온 것까지 기다립니다.** `.place-sheet`만 기다리면
 * 껍데기가 붙는 순간 통과해서, 내용이 차기 전에 찍힌 빈 그림이 남습니다.
 * 픽스처에 장소를 하나 더했더니 실내놀이터 그림이 통째로 빈 화면이 됐고,
 * 그림은 실패로 안 보여서 파일만 보면 아무 일도 없어 보입니다.
 *
 * 고르는 것도 번호가 아니라 **이름**입니다. 스텁은 만들어진 마커를 전부
 * 쌓아두고 PlaceMarkers는 살아 있는 핀을 다시 쓰기 때문에, 몇 번째가 어느
 * 장소인지는 그때까지의 필터 조작과 장소 개수에 따라 달라집니다. 못 찾으면
 * 조용히 넘어가지 말고 멈춥니다.
 */
async function openSheet(page: Page, name: string) {
  const close = page.getByRole('button', { name: '닫기' });
  if (await close.isVisible().catch(() => false)) {
    await close.click();
    await page.waitForSelector('.place-sheet', { state: 'detached' });
  }

  const found = await page.evaluate((which: string) => {
    const markers = (window as unknown as Record<string, MarkerStub[]>).__mapStubMarkers;
    const marker = markers.find((candidate) => candidate.options.title === which);
    marker?.listeners.click?.();
    return !!marker;
  }, name);
  if (!found) throw new Error(`핀을 못 찾았습니다: ${name}`);
  // 시트가 뜬 것만으로는 부족합니다. 그 안에 이 장소가 들어와야 찍습니다.
  await page.getByRole('heading', { name }).waitFor();
  // 시트는 role="dialog"가 아닙니다. 모달이 아니라서 뗐고, 대신 클래스로 찾습니다.
  await page.waitForSelector('.place-sheet');
}

async function shoot(page: Page, name: string, fullPage = false) {
  const path = `${OUT_DIR}/${name}.png`;

  /*
   * 사진이 다 온 뒤에 찍습니다.
   *
   * 후기 사진은 다 받은 뒤에 스며들어 옵니다(회색에서 사진으로 한 프레임에
   * 바뀌면 깜빡임으로 읽혀서). 그래서 도착 전에 찍으면 회색 상자만 남고,
   * 그림만 보면 사진이 안 그려지는 줄 알게 됩니다. 실제로 한 번 그랬습니다.
   */
  try {
    await page.waitForFunction(() => [...document.images].every((image) => image.complete), null, {
      timeout: 2000,
    });
  } catch {
    // 화면 밖 lazy 사진 하나 때문에 전체가 멈추면 안 됩니다. 대신 알립니다.
    console.log('  (사진이 다 안 와서 그대로 찍습니다)');
  }

  /*
   * 애니메이션을 끝낸 자리에서 찍습니다.
   *
   * 탭 패널은 들어올 때 짧게 미끄러집니다. 누르자마자 찍으면 그 중간이
   * 찍혀서 글자가 제자리에 없는 그림이 남습니다. 실제 모습이 아닌데
   * 그림만 보면 정렬이 잘못된 줄 알고 멀쩡한 값을 고치게 됩니다.
   */
  await page.screenshot({ path, fullPage, animations: 'disabled' });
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
      // 의견 폼 링크가 그려지는 쪽을 찍습니다. 안 그려지는 쪽은 이 줄이
      // 없던 때의 그림과 같아서, 재는 값이 있는 쪽은 링크가 붙은 모양입니다.
      VITE_FEEDBACK_FORM_URL: 'https://forms.gle/screenshot-stub',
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
