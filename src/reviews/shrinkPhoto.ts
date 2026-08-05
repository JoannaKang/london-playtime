/**
 * 폰에서 고른 사진을 올릴 수 있는 크기로 줄입니다.
 *
 * 이 한 단계가 네 가지를 한꺼번에 처리합니다.
 *
 *   용량      요즘 폰 사진은 3~5MB입니다. 1600px JPEG면 300KB 안팎이 됩니다.
 *             이동 중 모바일 데이터로 5MB를 올리면 대개 중간에 끊깁니다.
 *
 *   형식      아이폰 기본이 HEIC입니다. 그대로 올리면 대부분의 브라우저에서
 *             안 보입니다. 다시 그려 내보내면 JPEG이 됩니다.
 *
 *   방향      EXIF에 "이 사진은 90도 돌려서 봐라"가 들어 있는 경우가 많습니다.
 *             그 값을 살려 그리지 않으면 세로로 찍은 입구 사진이 눕습니다.
 *
 *   위치      EXIF에는 찍은 자리의 좌표도 들어 있습니다. 다시 그리면 통째로
 *             사라집니다. 장소 좌표는 이미 우리가 아는 값이라 잃을 것이 없고,
 *             집에서 찍은 사진이 섞여 들어올 때 지켜줍니다.
 */

/** 긴 변의 최대 길이. 1600px면 폰 화면에서 확대해도 뭉개지지 않습니다. */
const MAX_EDGE = 1600;

/** 처음 시도할 품질. 0.8은 사진에서 눈에 띄는 손실이 거의 없는 구간입니다. */
const QUALITY = 0.8;

/**
 * 버킷 천장(1MB)보다 낮게 잡습니다.
 *
 * 천장에 딱 맞추면 계산과 실제가 몇 바이트만 어긋나도 업로드가 거절당하는데,
 * 그 실패는 사진을 다 고르고 보내기를 누른 다음에야 나타납니다.
 */
const MAX_BYTES = 900_000;

/** 너무 크면 품질을 이만큼씩 낮춰 다시 시도합니다. */
const QUALITY_STEP = 0.2;
const MIN_QUALITY = 0.4;

export class PhotoUnreadable extends Error {}

export interface ShrunkPhoto {
  blob: Blob;
  width: number;
  height: number;
}

/** 캔버스에서 우리가 실제로 쓰는 부분만 적습니다. */
export interface DrawTarget {
  width: number;
  height: number;
  drawImage: (source: CanvasImageSource, x: number, y: number, w: number, h: number) => void;
  toBlob: (type: string, quality: number) => Promise<Blob | null>;
}

export interface ShrinkDeps {
  decode?: (blob: Blob) => Promise<ImageBitmap>;
  createTarget?: (width: number, height: number) => DrawTarget;
}

/**
 * 긴 변이 max를 넘지 않게 줄인 크기.
 *
 * 원본보다 키우지 않습니다. 작은 사진을 늘리면 용량만 커지고 화질은 그대로라
 * 손해만 봅니다.
 *
 * 결과는 정수입니다. 캔버스 크기에 소수를 넣으면 브라우저마다 다르게 반올림해서
 * 저장한 크기와 실제 크기가 어긋납니다.
 */
export function fitWithin(width: number, height: number, max: number = MAX_EDGE) {
  const longest = Math.max(width, height);
  if (longest <= max || longest === 0) return { width, height };

  const scale = max / longest;
  // 반올림해서 0이 되는 것을 막습니다. 아주 가늘고 긴 사진에서 생깁니다.
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

export async function shrinkPhoto(file: Blob, deps: ShrinkDeps = {}): Promise<ShrunkPhoto> {
  const decode = deps.decode ?? defaultDecode;
  const createTarget = deps.createTarget ?? defaultTarget;

  let source: ImageBitmap;
  try {
    source = await decode(file);
  } catch {
    // 사진이 아니거나 이 브라우저가 못 읽는 형식입니다. 사용자가 고칠 수 있는
    // 일이므로 무엇을 하라고 말해줍니다.
    throw new PhotoUnreadable('이 사진은 읽지 못했어요. 다른 사진으로 해볼까요?');
  }

  const { width, height } = fitWithin(source.width, source.height);
  const target = createTarget(width, height);
  target.drawImage(source, 0, 0, width, height);
  // 다 그린 뒤 원본을 놓아줍니다. 폰에서 여러 장을 고르면 메모리가 금방 찹니다.
  source.close?.();

  /*
   * 너무 크면 품질을 낮춰 다시 내보냅니다.
   *
   * 크기를 더 줄이지 않고 품질만 낮추는 이유는, 1600px이 이미 "확대해서 볼 수
   * 있는 최소"라서입니다. 결이 많은 사진(나뭇잎, 자갈)은 같은 크기에서도 유난히
   * 크게 나오는데, 그건 화질이 아니라 압축의 문제입니다.
   */
  let quality = QUALITY;
  let blob = await encode(target, quality);

  while (blob.size > MAX_BYTES && quality > MIN_QUALITY) {
    quality = Math.max(MIN_QUALITY, quality - QUALITY_STEP);
    blob = await encode(target, quality);
  }

  /*
   * 끝까지 낮춰도 안 줄면 여기서 멈춥니다.
   *
   * 그냥 올리면 버킷이 크기 때문에 거절하는데, 그 실패는 "보내지 못했어요"로만
   * 보여서 사진이 문제인 줄 모릅니다. 다른 사진을 골라보라고 말해주는 편이
   * 낫습니다. 1600px을 0.4로 압축해서 이 천장을 넘는 폰 사진은 사실상 없어서,
   * 여기까지 오면 사진이 아닌 것을 사진으로 고른 경우에 가깝습니다.
   */
  if (blob.size > MAX_BYTES) {
    throw new PhotoUnreadable('이 사진은 너무 커요. 다른 사진으로 해볼까요?');
  }

  return { blob, width, height };
}

async function encode(target: DrawTarget, quality: number): Promise<Blob> {
  const blob = await target.toBlob('image/jpeg', quality);
  // 캔버스가 비었거나 브라우저가 거절한 경우입니다. 빈 파일을 올리면
  // 목록에 그릴 수 없는 사진이 남습니다.
  if (!blob) throw new PhotoUnreadable('사진을 준비하지 못했어요. 다시 골라주세요.');
  return blob;
}

/**
 * EXIF의 방향을 살려서 읽습니다.
 *
 * 이 옵션이 없으면 세로로 찍은 사진이 눕습니다. 폰 사진에서 아주 흔한 일이고,
 * 입구 사진이 누우면 무엇을 찍었는지 알아보기 어렵습니다.
 */
function defaultDecode(blob: Blob): Promise<ImageBitmap> {
  return createImageBitmap(blob, { imageOrientation: 'from-image' });
}

function defaultTarget(width: number, height: number): DrawTarget {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;

  const context = canvas.getContext('2d');
  if (!context) throw new PhotoUnreadable('사진을 준비하지 못했어요. 다시 골라주세요.');

  return {
    width,
    height,
    drawImage: (source, x, y, w, h) => context.drawImage(source, x, y, w, h),
    toBlob: (type, quality) =>
      new Promise((resolve) => canvas.toBlob((blob) => resolve(blob), type, quality)),
  };
}
