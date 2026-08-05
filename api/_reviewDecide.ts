import type { PlaceStatus } from '../src/shared/place.js';
import type { PlaceReview } from '../src/shared/review.js';
import type { UpdateResult } from './_supabase.js';

/**
 * 후기 한 건을 판정합니다.
 *
 * 장소 판정(_adminDecide)과 같은 자리이고 같은 규칙입니다. status는 클라이언트가
 * 정하지 못하고, 보내는 것은 decision(승인·거절·되돌리기)이며 그것이 어떤
 * status가 되는지는 여기서 정합니다.
 *
 * 다른 점은 사진입니다. 승인은 글의 상태만 바꾸는 것이 아니라 파일을 비공개
 * 버킷에서 공개 버킷으로 옮기는 일이기도 합니다. 되돌리기는 그 반대입니다.
 * 둘을 따로 두면 "지도에는 안 보이는데 사진은 공개 주소로 열리는" 상태가
 * 생깁니다.
 */

export type ReviewDecision = 'approve' | 'reject' | 'undo';

/** 장소와 목록이 다릅니다. 사진을 받으므로 person이 있고, duplicate는 없습니다. */
export const REVIEW_REJECT_NOTES = ['spam', 'person', 'thin'] as const;
export type ReviewRejectNote = (typeof REVIEW_REJECT_NOTES)[number];

export interface ReviewDecideResponse {
  status: number;
  body: { message: string };
}

export interface ReviewDecideDeps {
  /** 판정할 후기를 읽습니다. 관리자만 지나는 길이라 미승인도 보입니다. */
  load: (id: string) => Promise<PlaceReview | null>;
  /** 지금 상태가 from일 때만 바꾸고, 바뀐 행 수를 알려줍니다. */
  update: (id: string, from: PlaceStatus, patch: Record<string, unknown>) => Promise<UpdateResult>;
  /**
   * 사진을 옮깁니다.
   *
   * publish는 대기 버킷에서 공개 버킷으로, unpublish는 그 반대입니다.
   * 한 함수로 두는 이유는 두 방향이 늘 짝이기 때문입니다 — 한쪽만 있으면
   * 되돌린 뒤에도 사진이 공개 주소에 남습니다.
   */
  movePhoto: (
    path: string,
    direction: 'publish' | 'unpublish',
  ) => Promise<{ ok: true } | { ok: false; detail: string }>;
  now?: () => string;
  log?: (detail: string) => void;
}

const STATUSES: PlaceStatus[] = ['pending', 'approved', 'rejected'];
const DECISIONS: ReviewDecision[] = ['approve', 'reject', 'undo'];

export async function handleReviewDecide(
  raw: unknown,
  deps: ReviewDecideDeps,
): Promise<ReviewDecideResponse> {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return bad('보낸 내용을 읽지 못했어요.');
  }

  const input = raw as Record<string, unknown>;
  const id = typeof input.id === 'string' && input.id.length > 0 ? input.id : null;
  const from = STATUSES.find((status) => status === input.from);
  const decision = DECISIONS.find((candidate) => candidate === input.decision);

  if (!id || !from || !decision) return bad('보낸 내용을 확인해주세요.');

  const review = await deps.load(id);
  // 이미 지워졌거나 애초에 없는 것입니다. 이 뒤의 사진 옮기기가 엉뚱한
  // 파일을 건드리지 않도록 여기서 멈춥니다.
  if (!review) return { status: 404, body: { message: '그 후기를 찾지 못했어요.' } };

  const now = deps.now?.() ?? new Date().toISOString();

  if (decision === 'reject') {
    const note = REVIEW_REJECT_NOTES.find((candidate) => candidate === input.reason);
    if (!note) return bad('거절 사유를 함께 보내주세요.');

    /*
     * 사진은 옮기지 않습니다. 대기 버킷에 남아 오래된 것부터 지워집니다.
     * 거절한 사진을 공개 버킷으로 옮길 이유가 없고, 지금 지우면 되돌리기가
     * 불가능해집니다.
     */
    return finish(
      deps,
      id,
      from,
      { status: 'rejected', reviewed_at: now, review_note: note },
    );
  }

  if (decision === 'approve') {
    /*
     * 관리자가 고른 사진만 남깁니다.
     *
     * 보내지 않으면 전부 남깁니다. 글은 멀쩡한데 사진에 남의 아이 얼굴만
     * 있는 경우가 가장 흔할 텐데, 전체 거절로 처리하면 좋은 글이 버려지고
     * 전체 승인으로 처리하면 얼굴이 공개 버킷으로 갑니다.
     *
     * 무엇을 남길지는 저장된 목록에서 고릅니다. 보낸 경로를 그대로 쓰면
     * 이 후기와 상관없는 파일을 공개 버킷으로 옮길 수 있습니다.
     */
    const asked = readKeep(input.keepPhotos);
    const keep = asked === null ? review.photos : review.photos.filter((p) => asked.has(p.path));

    for (const photo of keep) {
      const moved = await deps.movePhoto(photo.path, 'publish');
      if (!moved.ok) {
        deps.log?.(moved.detail);
        /*
         * 하나라도 실패하면 상태를 바꾸지 않습니다. 승인해두고 사진만 빠지면
         * 화면에는 "사진 있는 후기"로 보이는데 그림이 안 뜹니다. 다시 눌러
         * 통째로 시도하는 편이 낫습니다.
         */
        return { status: 502, body: { message: '사진을 옮기지 못했어요. 다시 눌러주세요.' } };
      }
    }

    return finish(deps, id, from, {
      status: 'approved',
      reviewed_at: now,
      review_note: null,
      // 뺀 사진은 목록에서도 지웁니다. 대기 버킷의 파일은 그대로 두었다가
      // 오래된 것부터 지워집니다.
      photos: keep,
    });
  }

  /*
   * 되돌리기.
   *
   * 승인하며 공개 버킷으로 옮긴 사진을 대기 버킷으로 되돌립니다. 이걸
   * 빼먹으면 지도에는 안 보이는데 사진은 공개 주소로 열리는 상태가 됩니다.
   *
   * 거절을 되돌리는 경우에는 옮긴 적이 없어서 실패하는데, 그건 정상입니다.
   * 그래서 실패해도 멈추지 않고 로그만 남깁니다 -- 되돌리기가 사진 때문에
   * 막히면 잘못 누른 판정을 고칠 방법이 사라집니다.
   */
  if (from === 'approved') {
    for (const photo of review.photos) {
      const moved = await deps.movePhoto(photo.path, 'unpublish');
      if (!moved.ok) deps.log?.(moved.detail);
    }
  }

  return finish(deps, id, from, { status: 'pending', reviewed_at: null, review_note: null });
}

/**
 * 보낸 값을 "남길 경로" 묶음으로 좁힙니다.
 *
 * 아예 안 보냈으면 null입니다. 빈 배열과 구분해야 합니다 -- 빈 배열은
 * "사진을 다 빼주세요"라는 뜻이고, 없는 것은 "고르지 않았으니 전부"입니다.
 */
function readKeep(raw: unknown): Set<string> | null {
  if (!Array.isArray(raw)) return null;
  return new Set(raw.filter((item): item is string => typeof item === 'string'));
}

async function finish(
  deps: ReviewDecideDeps,
  id: string,
  from: PlaceStatus,
  patch: Record<string, unknown>,
): Promise<ReviewDecideResponse> {
  const result = await deps.update(id, from, patch);

  if (!result.ok) {
    deps.log?.(result.detail);
    return { status: 502, body: { message: '저장하지 못했어요. 잠시 뒤 다시 눌러주세요.' } };
  }

  /*
   * 아무 행도 바뀌지 않았습니다.
   *
   * 실패가 아니라 "네가 본 상태가 아니다"라는 답입니다. 판정한 뒤 뒤로가기로
   * 캐시된 목록이 뜨고 거기서 같은 카드를 다시 누를 때 여기로 옵니다.
   * 그대로 통과시키면 이미 지도에 올라간 후기가 조용히 내려갑니다.
   */
  if (result.changed === 0) {
    return { status: 409, body: { message: '이 건은 이미 처리했어요.' } };
  }

  return { status: 200, body: { message: '처리했어요.' } };
}

function bad(message: string): ReviewDecideResponse {
  return { status: 400, body: { message } };
}
