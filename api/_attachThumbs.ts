import { fetchThumb, type ThumbDeps } from './_linkThumb.js';
import type { PlaceLink } from '../src/shared/placeLink.js';

/**
 * 링크마다 썸네일을 받아 우리 버킷에 넣고, 경로를 붙여 돌려줍니다.
 *
 * 승인할 때 부릅니다. 장소 승인과 정정 승인 두 곳이 같은 함수를 쓰는
 * 이유는, 두 벌로 두면 한쪽에서만 그림이 붙는 상태가 조용히 생기기
 * 때문입니다.
 *
 * ---- 실패해도 승인을 막지 않습니다 ----
 *
 * 그림을 못 가져오면 thumbPath 없이 그대로 둡니다. 카드가 글자만으로
 * 그려질 뿐 링크는 살아 있습니다. 여기서 승인을 멈추면 인스타가 잠깐
 * 느린 날 관리자가 아무것도 승인하지 못합니다.
 *
 * ---- 이미 있는 것은 다시 안 받습니다 ----
 *
 * thumbPath가 있으면 건너뜁니다. 승인을 되돌렸다가 다시 누르는 일이
 * 있는데, 그때마다 남의 서버를 두드리고 버킷에 같은 그림을 또 넣을
 * 이유가 없습니다.
 */

export interface AttachDeps extends ThumbDeps {
  /** 그림을 공개 버킷에 넣습니다. */
  upload: (
    path: string,
    bytes: ArrayBuffer,
    contentType: string,
  ) => Promise<{ ok: true } | { ok: false; detail: string }>;
  /** 경로에 쓸 이름. 테스트에서 갈아끼웁니다. */
  newId?: () => string;
  now?: () => Date;
}

const EXTENSIONS: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

export async function attachThumbs(links: PlaceLink[], deps: AttachDeps): Promise<PlaceLink[]> {
  const attached: PlaceLink[] = [];

  for (const link of links) {
    // 순서대로 받습니다. 한꺼번에 던지면 링크가 여럿인 장소에서 남의
    // 서버에 동시에 몰리고, 서버 함수의 시간 제한에도 더 가까워집니다.
    attached.push(await one(link, deps));
  }

  return attached;
}

async function one(link: PlaceLink, deps: AttachDeps): Promise<PlaceLink> {
  if (link.thumbPath) return link;

  const found = await fetchThumb(link.url, deps);
  if (!found) return link;

  const path = pathFor(found.contentType, deps);
  const saved = await deps.upload(path, found.bytes, found.contentType);
  if (!saved.ok) {
    deps.log?.(`썸네일 저장 실패 ${saved.detail}`);
    return link;
  }

  return {
    ...link,
    thumbPath: path,
    // 제목은 링크에 이미 있으면 덮지 않습니다. 사람이 적은 것이 있다면
    // 그쪽이 낫습니다.
    ...(link.title || !found.title ? {} : { title: found.title }),
  };
}

/**
 * 연월 폴더 아래 임의의 이름.
 *
 * 후기 사진과 같은 규칙입니다. 원본 파일명을 쓰지 않는 이유는 그것이 남의
 * 서버가 정한 값이기 때문입니다 -- 빗금이나 점이 섞이면 경로가 됩니다.
 */
function pathFor(contentType: string, deps: AttachDeps): string {
  const at = deps.now?.() ?? new Date();
  const month = `${at.getUTCFullYear()}-${String(at.getUTCMonth() + 1).padStart(2, '0')}`;
  const id = deps.newId?.() ?? crypto.randomUUID();

  return `${month}/${id}.${EXTENSIONS[contentType] ?? 'jpg'}`;
}
