import type { PlaceLink } from '../src/shared/placeLink.js';
import type { PlaceStatus } from '../src/shared/place.js';
import { readReviewNote } from '../src/shared/reviewNote.js';
import type { UpdateResult } from './_supabase.js';

/**
 * 판정 한 건을 저장할지 정합니다.
 *
 * 요청과 응답의 모양을 모르는 순수 함수입니다. 인증은 부르는 쪽이 맡습니다.
 *
 * status는 클라이언트가 정하지 못합니다. 보내는 것은 decision(승인·거절·되돌리기)
 * 이고, 그것이 어떤 status가 되는지는 여기서 정합니다. 제출 폼의 PlaceDraft에
 * status 자리를 아예 만들지 않은 것과 같은 이유입니다 — 보낼 수 있게 두면
 * 언젠가 보냅니다.
 */

export type Decision = 'approve' | 'reject' | 'undo';

export interface DecideResponse {
  status: number;
  body: { message: string };
}

export interface DecideDeps {
  /** 지금 상태가 from일 때만 바꾸고, 바뀐 행 수를 알려줍니다. */
  update: (id: string, from: PlaceStatus, patch: Record<string, unknown>) => Promise<UpdateResult>;
  /**
   * 이 장소에 달린 링크. 승인할 때만 부릅니다.
   *
   * 선택입니다. 없으면 썸네일 없이 승인만 합니다 -- 이 단계가 안 돌아도
   * 장소는 지도에 올라야 합니다.
   */
  loadLinks?: (id: string) => Promise<PlaceLink[]>;
  /** 링크에 썸네일을 붙입니다. 남의 서버를 두드리는 일이라 선택입니다. */
  attachThumbs?: (links: PlaceLink[]) => Promise<PlaceLink[]>;
  /** 판정 시각. 테스트에서 고정할 수 있게 받습니다. */
  now?: () => string;
  log?: (detail: string) => void;
}

const STATUSES: PlaceStatus[] = ['pending', 'approved', 'rejected'];
const DECISIONS: Decision[] = ['approve', 'reject', 'undo'];

export async function handleDecide(body: unknown, deps: DecideDeps): Promise<DecideResponse> {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    return bad('보낸 내용을 읽지 못했어요.');
  }

  const raw = body as Record<string, unknown>;
  const id = typeof raw.id === 'string' && raw.id.length > 0 ? raw.id : null;
  const from = STATUSES.find((status) => status === raw.from);
  const decision = DECISIONS.find((candidate) => candidate === raw.decision);

  if (!id || !from || !decision) return bad('보낸 내용을 확인해주세요.');

  const patch = patchFor(decision, raw.reason, deps.now?.() ?? new Date().toISOString());
  if (!patch) return bad('거절 사유를 함께 보내주세요.');

  /*
   * 승인할 때 링크의 썸네일을 받아 둡니다.
   *
   * 여기가 그 링크를 관리자가 눈으로 본 직후입니다. 제출 시점에 받으면
   * 아무나 우리 서버로 남의 주소를 열게 하는 길이 열립니다.
   *
   * 상태를 바꾸기 전에 받습니다. 그래서 그새 다른 사람이 먼저 판정했다면
   * 받아둔 그림이 버킷에 홀로 남습니다. 20KB짜리이고 드문 일이라, 승인을
   * 두 번 쓰는 것보다 낫다고 봤습니다.
   */
  if (decision === 'approve' && deps.loadLinks && deps.attachThumbs) {
    const links = await deps.loadLinks(id);
    // 붙일 것이 없으면 남의 서버를 두드리지 않습니다.
    if (links.some((link) => !link.thumbPath)) {
      patch.links = await deps.attachThumbs(links);
    }
  }

  const result = await deps.update(id, from, patch);

  if (!result.ok) {
    deps.log?.(result.detail);
    return { status: 502, body: { message: '저장하지 못했어요. 잠시 뒤 다시 눌러주세요.' } };
  }

  /*
   * 아무 행도 바뀌지 않았습니다.
   *
   * 실패가 아니라 "네가 본 상태가 아니다"라는 답입니다. 관리자가 승인한 뒤
   * 뒤로가기로 캐시된 목록이 뜨고 거기서 같은 카드를 다시 판정하려 할 때
   * 여기로 옵니다. 그대로 통과시키면 이미 지도에 올라간 장소가 조용히
   * 내려갑니다.
   */
  if (result.changed === 0) {
    return { status: 409, body: { message: '이 건은 이미 처리했어요.' } };
  }

  return { status: 200, body: { message: '처리했어요.' } };
}

/**
 * 결정을 컬럼 값으로 옮깁니다.
 *
 * 거절 사유가 없거나 우리가 모르는 값이면 null을 돌려줍니다. 화면이 보낸
 * 값을 그대로 믿지 않습니다 — DB의 CHECK 제약에 걸려 죽는 것보다, 여기서
 * 한국어로 답하는 편이 낫습니다.
 */
function patchFor(
  decision: Decision,
  reason: unknown,
  now: string,
): Record<string, unknown> | null {
  if (decision === 'approve') {
    // 승인에는 사유가 없습니다. 예전 사유가 남아 있으면 지웁니다.
    return { status: 'approved', reviewed_at: now, review_note: null };
  }

  if (decision === 'reject') {
    const note = readReviewNote(reason);
    return note ? { status: 'rejected', reviewed_at: now, review_note: note } : null;
  }

  /*
   * 되돌리기.
   *
   * 판정하기 전으로 완전히 되돌립니다. reviewed_at을 남겨두면 "처리한 것"
   * 목록에 계속 나타나면서 대기 줄에도 있는, 두 곳에 동시에 있는 상태가
   * 됩니다.
   *
   * 관리자가 승인하며 고친 값(핀 위치 등)은 그대로 남습니다. 원본을 따로
   * 보관하지 않기 때문인데, 자기가 고친 값이고 다시 대기 줄에 서므로 또
   * 고칠 수 있습니다.
   */
  return { status: 'pending', reviewed_at: null, review_note: null };
}

function bad(message: string): DecideResponse {
  return { status: 400, body: { message } };
}
