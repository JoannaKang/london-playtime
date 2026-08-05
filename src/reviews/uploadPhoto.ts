import { readSupabaseConfig } from '../data/supabaseConfig';
import { shrinkPhoto, type ShrinkDeps } from './shrinkPhoto';

/**
 * 고른 사진 한 장을 줄여서 올립니다.
 *
 * 세 걸음입니다.
 *
 *   1. 줄이기      1600px JPEG. 용량·형식·방향·위치정보를 한꺼번에 처리합니다.
 *   2. 자리 받기   서버가 "이 경로에 한 번" 만 허락하는 주소를 만들어 줍니다.
 *   3. 올리기      그 주소로 파일만 보냅니다. 우리 서버를 지나지 않습니다.
 *
 * 줄이기를 먼저 하는 이유는 실패가 값싸기 때문입니다. 사진이 아닌 파일을
 * 골랐다면 자리를 받기 전에 알게 되고, 쓰이지 않는 자리가 남지 않습니다.
 */

export interface UploadedPhoto {
  /** 버킷 안에서의 경로. 후기와 함께 서버로 보냅니다. */
  path: string;
  width: number;
  height: number;
  /**
   * 줄인 결과. 화면이 미리보기에 씁니다.
   *
   * 고른 파일을 그대로 미리보기에 쓰면 아이폰의 HEIC가 크롬에서 안 그려집니다.
   * 여기 담긴 것은 이미 JPEG이라 어디서나 뜹니다. 올린 사진을 다시 내려받아
   * 보여줄 필요도 없습니다 -- 방금 만든 것이 손안에 있습니다.
   */
  blob: Blob;
}

export class PhotoUploadFailed extends Error {}

export interface UploadDeps {
  /** 자리를 받아옵니다. 테스트에서 갈아끼웁니다. */
  requestSlot?: () => Promise<{ path: string; url: string }>;
  /** 받은 주소로 파일을 보냅니다. */
  put?: (url: string, blob: Blob) => Promise<{ ok: boolean; status: number }>;
  shrink?: ShrinkDeps;
}

export async function uploadPhoto(file: Blob, deps: UploadDeps = {}): Promise<UploadedPhoto> {
  const requestSlot = deps.requestSlot ?? defaultSlot;
  const put = deps.put ?? defaultPut;

  // 줄이기가 실패하면 그쪽 문구를 그대로 올립니다. "이 사진은 읽지 못했어요"는
  // 사용자가 고칠 수 있는 말이라 우리 문구로 덮으면 손해입니다.
  const { blob, width, height } = await shrinkPhoto(file, deps.shrink);

  let slot: { path: string; url: string };
  try {
    slot = await requestSlot();
  } catch (error) {
    throw asFailure(error, '사진을 올릴 준비를 못 했어요.');
  }

  let result: { ok: boolean; status: number };
  try {
    result = await put(slot.url, blob);
  } catch (error) {
    throw asFailure(error, '사진을 올리지 못했어요. 연결을 확인해주세요.');
  }

  /*
   * 여기서 거절당하는 경우는 대개 버킷이 크기나 형식을 막은 것입니다.
   * 그런데 우리는 이미 줄여서 보냈으므로, 여기까지 왔다면 설정이 어긋난
   * 것에 가깝습니다. 상태 번호를 남겨야 폰에서도 구분할 수 있습니다.
   */
  if (!result.ok) {
    throw new PhotoUploadFailed(`사진을 올리지 못했어요. (${result.status})`);
  }

  return { path: slot.path, width, height, blob };
}

function asFailure(error: unknown, fallback: string): PhotoUploadFailed {
  // 우리 오류는 이미 한국어라 그대로 씁니다. 브라우저가 던진 영어를
  // 그대로 보여주면 무엇이 잘못됐는지 알 수 없습니다.
  return error instanceof PhotoUploadFailed ? error : new PhotoUploadFailed(fallback);
}

async function defaultSlot(): Promise<{ path: string; url: string }> {
  const response = await fetch('/api/photos', { method: 'POST' });
  if (!response.ok) throw new PhotoUploadFailed(`사진을 올릴 준비를 못 했어요. (${response.status})`);

  const payload: unknown = await response.json();
  const { path, url } = (payload ?? {}) as { path?: unknown; url?: unknown };

  // 우리 서버가 만든 응답이 아닙니다. 함수가 배포되지 않았거나 프록시가
  // 끼어든 경우인데, 그대로 진행하면 undefined 주소로 올리게 됩니다.
  if (typeof path !== 'string' || typeof url !== 'string') {
    throw new PhotoUploadFailed('사진을 올릴 준비를 못 했어요.');
  }

  return { path, url };
}

/**
 * 서명 주소로 파일만 보냅니다.
 *
 * 토큰이 주소에 들어 있는데도 공개 키를 함께 보냅니다. 그 토큰은 저장소
 * 서비스가 보는 것이고, 그 앞의 관문은 요청마다 apikey를 봅니다. 빼면
 * 저장소에 닿기도 전에 거절당하는데, 화면에는 그냥 "올리지 못했어요"로만
 * 보여서 원인을 찾기가 아주 어렵습니다.
 *
 * 이 키는 브라우저에 이미 들어 있는 값입니다. 여기서 새로 노출되는 것은
 * 없습니다.
 */
async function defaultPut(url: string, blob: Blob) {
  const config = readSupabaseConfig(import.meta.env);
  const headers: Record<string, string> = { 'content-type': 'image/jpeg' };

  if (config) {
    headers.apikey = config.publishableKey;
    headers.authorization = `Bearer ${config.publishableKey}`;
  }

  const response = await fetch(url, { method: 'PUT', headers, body: blob });
  return { ok: response.ok, status: response.status };
}
