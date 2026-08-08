import { UNUSED_PHOTO_DAYS } from '../src/shared/retention.js';
import { collectReferenced, pickExpired, type PendingObject } from './_sweepPhotos.js';

/**
 * 대기 버킷을 한 번 쓸어냅니다.
 *
 * 목록을 얻고, 누가 쓰고 있는지 확인하고, 오래된 고아만 지웁니다. 세 걸음
 * 각각은 이미 따로 있고 여기는 순서만 정합니다. 요청과 응답의 모양을 모르는
 * 순수 함수라 서버 없이 전부 확인됩니다 -- api/의 다른 판단들과 같은 자리입니다.
 *
 * 되돌릴 수 없는 일을 하는 코드라, 확신이 없으면 아무것도 안 하는 쪽으로
 * 기울입니다. 아래 두 군데가 그렇습니다.
 */

/**
 * 이만큼 지나고도 아무도 안 가리키면 버려진 것으로 봅니다.
 *
 * 방침(/privacy)이 인쇄하는 값과 같은 것입니다. 숫자가 한 개면 문서와
 * 코드가 어긋날 자리가 없습니다.
 */
export const AGE_DAYS = UNUSED_PHOTO_DAYS;

export interface CleanupDeps {
  list: () => Promise<{ ok: true; objects: PendingObject[] } | { ok: false; detail: string }>;
  /**
   * 후기 행의 photos 칸을 가져옵니다.
   *
   * truncated는 "한 번에 다 못 봤다"입니다. 이 값이 참이면 못 본 행이
   * 가리키는 사진이 있을 수 있어서, 쓸기를 통째로 건너뜁니다.
   */
  loadReferenced: () => Promise<
    { ok: true; rows: unknown; truncated: boolean } | { ok: false; detail: string }
  >;
  remove: (paths: string[]) => Promise<{ ok: true; removed: number } | { ok: false; detail: string }>;
  now: Date;
  log?: (detail: string) => void;
}

export interface CleanupResponse {
  status: number;
  body: { scanned?: number; removed?: number; message: string };
}

export async function cleanupPhotos(deps: CleanupDeps): Promise<CleanupResponse> {
  const listed = await deps.list();
  if (!listed.ok) {
    deps.log?.(`목록 실패: ${listed.detail}`);
    return { status: 502, body: { message: '목록을 읽지 못했어요.' } };
  }

  const referenced = await deps.loadReferenced();
  if (!referenced.ok) {
    deps.log?.(`참조 조회 실패: ${referenced.detail}`);
    return { status: 502, body: { message: '후기를 읽지 못했어요.' } };
  }

  /*
   * 참조 목록이 잘렸으면 한 장도 지우지 않습니다.
   *
   * 못 본 행이 가리키는 사진을 "아무도 안 쓴다"로 읽으면 멀쩡한 후기의
   * 사진이 사라집니다. 잘못 남긴 파일은 내일 다시 볼 수 있지만 잘못 지운
   * 사진은 그것으로 끝입니다.
   */
  if (referenced.truncated) {
    deps.log?.('후기가 한 번에 안 들어와 이번 쓸기를 건너뜁니다.');
    return { status: 200, body: { scanned: listed.objects.length, removed: 0, message: '건너뛰었어요.' } };
  }

  const expired = pickExpired({
    objects: listed.objects,
    referenced: collectReferenced(referenced.rows),
    now: deps.now,
    ageDays: AGE_DAYS,
  });

  const removed = await deps.remove(expired);
  if (!removed.ok) {
    deps.log?.(`삭제 실패: ${removed.detail}`);
    return { status: 502, body: { message: '지우지 못했어요.' } };
  }

  return {
    status: 200,
    body: { scanned: listed.objects.length, removed: removed.removed, message: '쓸었어요.' },
  };
}
