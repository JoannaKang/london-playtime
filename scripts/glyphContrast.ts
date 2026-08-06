import { readFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { CATEGORY_GLYPHS } from '../src/places/categoryGlyphs';
import { INITIAL_CATEGORIES } from '../src/shared/taxonomy';

/**
 * 글리프가 실제 크기에서 보이는지 재봅니다.
 *
 * 단위 테스트로는 못 잡습니다. jsdom에는 래스터라이저가 없어서 획이 몇
 * 픽셀로 그려지는지, 안티에일리어싱으로 얼마나 흐려지는지 알 수 없습니다.
 * 그런데 이 그림들이 실패하는 방식이 정확히 그것입니다 -- 도면상으로는
 * 멀쩡한데 칩 안에서 회색으로 뭉개집니다.
 *
 * 실제로 그렇게 됐습니다. 배지가 20px이던 때 칩 안 글리프는 10.8 CSS px,
 * 획 1.1 유닛짜리 그림은 0.6 CSS px이었고, dpr2 기기에서 뮤지엄·베이비
 * 클래스·레스토랑은 절반이 3:1을 못 넘겼습니다. DESIGN.md 1절의 표현으로
 * "존재하지 않는 것"이고, 하필 2절이 "구분의 1차 신호"로 지정한 그림입니다.
 *
 * 사람이 기억할 규칙을 검사로 바꾸는 도구입니다. `npm run glyphs`.
 *
 * 색 짝은 INITIAL_CATEGORIES에서 가져옵니다. 시드는 진실의 출처가 아니지만
 * (CLAUDE.md), 이건 화면 코드가 아니라 도면을 검사하는 도구이고 도면은
 * 저장소에 있습니다. DB에만 있는 새 카테고리는 여기서 안 보이므로,
 * 글리프를 새로 넣을 때 시드에도 함께 넣어야 이 검사를 받습니다.
 */

/** 칩 안 글리프의 실제 크기. 배지 24px x scale(0.54). */
const CHIP_PX = 12.96;
/** 핀 머리 안 글리프. 24 좌표계 x scale(0.75). */
const PIN_PX = 18;
/**
 * dpr2에서 잽니다. dpr3보다 가혹하고, 아이폰 SE와 상당수 안드로이드가
 * 여기 있습니다. 가장 나쁜 조건에서 재는 것이 맞습니다.
 */
const DPR = 2;

/** 칩에서 3:1을 넘어야 하는 최소 면적. 이유는 categoryGlyphs.ts 머리 주석에. */
const MIN_CONTRAST_AREA = 65;
/** 13px 회색조에서 다른 글리프와 이만큼 닮으면 같은 그림입니다. */
const MAX_CORRELATION = 0.7;

/**
 * 알고 미룬 쌍.
 *
 * 나무와 쇼핑백은 둘 다 "큰 덩어리 하나 + 작은 부속"이라 작은 크기에서
 * 모양 정보를 잃습니다. 획을 굵히거나 가늘게 해서는 안 갈라지고 형태를
 * 바꿔야 하는데, 그건 「공원」과 「쇼핑」을 무엇으로 그릴지 다시 정하는
 * 일이라 따로 결정할 몫입니다.
 *
 * 여기 적어두는 이유는 **새로 생긴 충돌과 구별하기 위해서**입니다. 그냥
 * 빨간 채로 두면 아무도 이 검사를 돌리지 않게 되고, 그러면 다음 충돌도
 * 안 보입니다. 형태를 고치면 이 줄을 지우세요.
 */
const KNOWN_CLASH = new Set(['tree ↔ bag']);

/** 한글은 두 칸을 차지합니다. 표가 어긋나지 않게 세어 맞춥니다. */
function pad(text: string, width: number): string {
  let seen = 0;
  for (const ch of text) seen += /[ᄀ-ᇿ　-鿿가-힯]/.test(ch) ? 2 : 1;
  return text + ' '.repeat(Math.max(1, width - seen));
}

function tokenValue(name: string): string {
  const css = readFileSync('src/index.css', 'utf8');
  const found = new RegExp(`--${name}:\\s*(#[0-9a-f]{6})`, 'i').exec(css);
  if (!found) throw new Error(`색 토큰을 못 찾았습니다: --${name}`);
  return found[1];
}

interface Subject {
  iconKey: string;
  label: string;
  tint: string;
  ink: string;
  path: string;
}

function subjects(): Subject[] {
  return INITIAL_CATEGORIES.filter((category) => CATEGORY_GLYPHS[category.iconKey]).map(
    (category) => ({
      iconKey: category.iconKey,
      label: category.label,
      tint: tokenValue(`${category.colorToken}-tint`),
      ink: tokenValue(`${category.colorToken}-ink`),
      path: CATEGORY_GLYPHS[category.iconKey],
    }),
  );
}

interface Measured {
  iconKey: string;
  label: string;
  chip: number;
  pin: number;
  /** 13px 회색조 픽셀값. 쌍별로 얼마나 닮았는지 재는 데 씁니다. */
  shape: number[];
}

/** screenshot.ts와 같은 이유로 있는 브라우저를 직접 가리킵니다. */
const CHROMIUM_PATH = '/opt/pw-browsers/chromium-1194/chrome-linux/chrome';

async function measure(list: Subject[]): Promise<Measured[]> {
  const browser = await chromium.launch({ executablePath: CHROMIUM_PATH });
  try {
    const page = await browser.newPage();
    /*
     * tsx가 함수마다 __name 표시를 붙이는데 브라우저에는 그런 것이 없어서,
     * 아래 함수를 페이지로 옮기는 순간 ReferenceError가 납니다.
     * screenshot.ts의 stubSource가 같은 자리에서 같은 처리를 합니다.
     * 문자열로 넘기는 것이 요점입니다 -- 함수로 넘기면 그것도 변환됩니다.
     */
    await page.evaluate('globalThis.__name = globalThis.__name || ((value) => value)');

    return await page.evaluate(
      async ({ list, CHIP_PX, PIN_PX, DPR }) => {
        const channel = (v: number) => {
          const c = v / 255;
          return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
        };
        const luminance = ([r, g, b]: number[]) =>
          0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
        const contrast = (a: number[], b: number[]) => {
          const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
          return (hi + 0.05) / (lo + 0.05);
        };
        const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

        const paint = async (path: string, px: number, fill: string, bg: string) => {
          const svg =
            `<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}" ` +
            `viewBox="0 0 24 24"><path d="${path}" fill="${fill}"/></svg>`;
          const image = new Image();
          image.src = `data:image/svg+xml;base64,${btoa(svg)}`;
          await image.decode();
          const canvas = document.createElement('canvas');
          canvas.width = px;
          canvas.height = px;
          const ctx = canvas.getContext('2d')!;
          ctx.fillStyle = bg;
          ctx.fillRect(0, 0, px, px);
          ctx.drawImage(image, 0, 0);
          return ctx.getImageData(0, 0, px, px).data;
        };

        /** 얹힌 자리 중 3:1을 넘는 비율. 안티에일리어싱으로 흐려진 만큼이 빠집니다. */
        const passing = async (path: string, cssPx: number, ink: string, tint: string) => {
          const px = Math.round(cssPx * DPR);
          const data = await paint(path, px, ink, tint);
          const bg = rgb(tint);
          let drawn = 0;
          let pass = 0;
          for (let i = 0; i < px * px; i++) {
            const pixel = [data[i * 4], data[i * 4 + 1], data[i * 4 + 2]];
            if (pixel[0] === bg[0] && pixel[1] === bg[1] && pixel[2] === bg[2]) continue;
            drawn++;
            if (contrast(pixel, bg) >= 3) pass++;
          }
          return drawn === 0 ? 0 : Math.round((100 * pass) / drawn);
        };

        const out = [];
        for (const item of list) {
          const grey = await paint(item.path, 13, '#000', '#fff');
          const shape = [];
          for (let i = 0; i < 13 * 13; i++) shape.push(255 - grey[i * 4]);

          out.push({
            iconKey: item.iconKey,
            label: item.label,
            chip: await passing(item.path, CHIP_PX, item.ink, item.tint),
            pin: await passing(item.path, PIN_PX, item.ink, item.tint),
            shape,
          });
        }
        return out;
      },
      { list, CHIP_PX, PIN_PX, DPR },
    );
  } finally {
    await browser.close();
  }
}

function correlation(a: number[], b: number[]): number {
  const mean = (v: number[]) => v.reduce((sum, n) => sum + n, 0) / v.length;
  const [ma, mb] = [mean(a), mean(b)];
  let top = 0;
  let da = 0;
  let db = 0;
  for (let i = 0; i < a.length; i++) {
    top += (a[i] - ma) * (b[i] - mb);
    da += (a[i] - ma) ** 2;
    db += (b[i] - mb) ** 2;
  }
  return top / Math.sqrt(da * db);
}

const measured = await measure(subjects());
const problems: string[] = [];

console.log(`\n칩·핀에서 3:1을 넘는 면적 (dpr${DPR})\n`);
console.log('  글리프              카테고리        칩     핀');
for (const item of [...measured].sort((a, b) => a.chip - b.chip)) {
  const flag = item.chip < MIN_CONTRAST_AREA ? ' ←' : '';
  console.log(
    `  ${pad(item.iconKey, 20)}${pad(item.label, 18)}${String(item.chip).padStart(4)}%${String(item.pin).padStart(6)}%${flag}`,
  );
  if (item.chip < MIN_CONTRAST_AREA) {
    problems.push(`${item.iconKey}: 칩에서 ${item.chip}% (${MIN_CONTRAST_AREA}% 이상이어야 합니다)`);
  }
}

const pairs: Array<[string, number]> = [];
for (let i = 0; i < measured.length; i++) {
  for (let j = i + 1; j < measured.length; j++) {
    pairs.push([
      `${measured[i].iconKey} ↔ ${measured[j].iconKey}`,
      correlation(measured[i].shape, measured[j].shape),
    ]);
  }
}
pairs.sort((a, b) => b[1] - a[1]);

console.log('\n13px에서 서로 닮은 정도 (위에서 다섯 쌍)\n');
for (const [name, value] of pairs.slice(0, 5)) {
  const flag = value < MAX_CORRELATION ? '' : KNOWN_CLASH.has(name) ? ' (알고 미룬 것)' : ' ←';
  console.log(`  ${pad(name, 34)}${value.toFixed(2)}${flag}`);
}
for (const [name, value] of pairs) {
  if (value >= MAX_CORRELATION && !KNOWN_CLASH.has(name)) {
    problems.push(`${name}: 닮은 정도 ${value.toFixed(2)} (${MAX_CORRELATION} 미만이어야 합니다)`);
  }
}

if (problems.length > 0) {
  console.log('\n걸리는 것:\n');
  for (const line of problems) console.log(`  ${line}`);
  console.log('\n고치는 법은 src/places/categoryGlyphs.ts 머리 주석에 있습니다.\n');
  process.exit(1);
}

console.log('\n전부 통과했습니다.\n');
