import type { AttributeValue } from '../src/shared/attributeValue.js';
import type { Coordinates, PlaceStatus } from '../src/shared/place.js';
import { applyAttributeChanges, type AttributeChanges } from '../src/shared/placeEdit.js';
import { readLink, type PlaceLink } from '../src/shared/placeLink.js';
import { RETIRED } from '../src/shared/reviewNote.js';
import type { UpdateResult } from './_supabase.js';

/**
 * 정정 제안 한 건을 판정합니다.
 *
 * 앞의 두 판정과 결정적으로 다릅니다. 장소·후기 승인은 그 행의 status 한 칸을
 * 바꾸는 일이지만, 정정 승인은 **다른 표(places)를 실제로 고치는 일**입니다.
 * 지도가 읽는 바로 그 행입니다.
 *
 * ---- 왜 큐가 보내준 값을 안 믿고 다시 읽는가 ----
 *
 * 관리자가 카드를 열어둔 사이에 다른 제안이 승인됐을 수 있습니다. 큐가 담아준
 * attributes로 계산하면 그 사이의 변경을 덮어씁니다. 지금 값을 다시 읽어
 * 그 위에 얹어야 applyAttributeChanges가 "본 값과 다르다"를 알아보고 그 줄을
 * 건너뜁니다.
 *
 * ---- 왜 되돌리기가 없는가 ----
 *
 * 승인이 places를 고치고 나면 되돌리려면 예전 값을 되써야 하는데, 그 사이
 * 또 누가 고쳤는지 알 수 없습니다. 잘못 승인한 값은 되돌리기가 아니라 새
 * 정정으로 고칩니다 -- 그게 이 서비스가 원래 하는 일이기도 합니다.
 */

export type EditDecision = 'approve' | 'reject';

/** 정정 전용입니다. 사진이 없어 person이 없고, 그새 바뀐 경우가 따로 있습니다. */
export const EDIT_REJECT_NOTES = ['spam', 'wrong', 'stale'] as const;
export type EditRejectNote = (typeof EDIT_REJECT_NOTES)[number];

/** 판정할 때 필요한 제안의 알맹이. 장소 맥락은 여기 없습니다 -- 따로 읽습니다. */
export interface StoredEdit {
  changes: AttributeChanges;
  newCategorySlug: string | null;
  closed: boolean;
  /** "가봤는데 다 맞아요". 바꾸는 것 없이 확인 시각만 새로 고칩니다. */
  confirmed: boolean;
  /** 이 장소에 더하자는 링크. 없으면 null입니다. */
  link: string | null;
  /**
   * 옮기자는 핀 자리. 없으면 null입니다.
   *
   * 이름·주소와 달리 좌표는 정정으로 고칠 수 있습니다. 그 자리에 서 본
   * 사람이 구글맵보다 잘 알고, 이 서비스는 원래 핀을 손으로 찍게 합니다.
   */
  location: Coordinates | null;
}

/** 지금 장소. 판정 직전에 다시 읽은 값입니다. */
export interface PlaceNow {
  categorySlug: string;
  attributes: Record<string, AttributeValue>;
  /** 지금 달려 있는 링크. 더할 때 중복을 피하려면 지금 값을 알아야 합니다. */
  links: PlaceLink[];
  /** 지금 핀 자리. 제안이 이미 그 자리를 가리키면 아무것도 안 합니다. */
  location: Coordinates;
}

export interface EditDecideResponse {
  status: number;
  body: { message: string };
}

export interface EditDecideDeps {
  /** 판정할 제안을 읽습니다. 관리자만 지나는 길이라 미승인도 보입니다. */
  loadEdit: (id: string) => Promise<StoredEdit | null>;
  /** 판정 직전의 장소. 큐가 담아준 값이 아니라 지금 값이어야 합니다. */
  loadPlace: (id: string) => Promise<PlaceNow | null>;
  /** 지도가 읽는 그 행을 고칩니다. */
  updatePlace: (id: string, patch: Record<string, unknown>) => Promise<UpdateResult>;
  /** 지금 상태가 from일 때만 바꾸고, 바뀐 행 수를 알려줍니다. */
  updateEdit: (id: string, from: PlaceStatus, patch: Record<string, unknown>) => Promise<UpdateResult>;
  /**
   * 링크에 썸네일을 붙입니다. 없으면 글자 카드로 남습니다.
   *
   * 선택인 이유는 이것이 남의 서버를 두드리는 일이기 때문입니다. 테스트가
   * 매번 그걸 흉내내야 하면 정작 보고 싶은 판정 흐름이 묻힙니다.
   */
  attachThumbs?: (links: PlaceLink[]) => Promise<PlaceLink[]>;
  now?: () => string;
  log?: (detail: string) => void;
}

const STATUSES: PlaceStatus[] = ['pending', 'approved', 'rejected'];
const DECISIONS: EditDecision[] = ['approve', 'reject'];

export async function handleEditDecide(
  raw: unknown,
  deps: EditDecideDeps,
): Promise<EditDecideResponse> {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return bad('보낸 내용을 읽지 못했어요.');
  }

  const input = raw as Record<string, unknown>;
  const id = typeof input.id === 'string' && input.id.length > 0 ? input.id : null;
  const placeId = typeof input.placeId === 'string' && input.placeId.length > 0 ? input.placeId : null;
  const from = STATUSES.find((status) => status === input.from);
  const decision = DECISIONS.find((candidate) => candidate === input.decision);

  if (!id || !placeId || !from || !decision) return bad('보낸 내용을 확인해주세요.');

  const now = deps.now?.() ?? new Date().toISOString();

  if (decision === 'reject') {
    const note = EDIT_REJECT_NOTES.find((candidate) => candidate === input.reason);
    if (!note) return bad('거절 사유를 함께 보내주세요.');

    // 거절은 places를 건드리지 않습니다. 지도는 그대로입니다.
    return finish(deps, id, from, { status: 'rejected', reviewed_at: now, review_note: note });
  }

  const edit = await deps.loadEdit(id);
  // 이미 지워졌거나 애초에 없는 것입니다. 이 뒤가 엉뚱한 장소를 고치지
  // 않도록 여기서 멈춥니다.
  if (!edit) return { status: 404, body: { message: '그 제안을 찾지 못했어요.' } };

  const place = await deps.loadPlace(placeId);
  if (!place) return { status: 404, body: { message: '그 장소를 찾지 못했어요.' } };

  /*
   * 폐업 신고 승인.
   *
   * 속성을 고치는 것이 아니라 장소를 지도에서 내리는 일입니다. 이미 승인된
   * 장소를 내릴 때 붙이는 사유가 retired입니다(reviewNote.ts).
   *
   * 지우지 않습니다. 다시 열었을 때 되살릴 수 있어야 하고, 지우면 그 장소에
   * 달린 후기까지 함께 사라집니다.
   */
  if (edit.closed) {
    const downed = await deps.updatePlace(placeId, {
      status: 'rejected',
      reviewed_at: now,
      review_note: RETIRED,
    });
    if (!downed.ok) {
      deps.log?.(downed.detail);
      return { status: 502, body: { message: '지도에서 내리지 못했어요. 다시 눌러주세요.' } };
    }
    if (downed.changed === 0) return gone();

    return finish(deps, id, from, { status: 'approved', reviewed_at: now, review_note: null });
  }

  /*
   * 관리자가 고른 줄만 반영합니다.
   *
   * 안 보내면 전부입니다. 한 줄은 맞고 한 줄은 틀린 제안이 가장 흔한데,
   * 전체 거절이면 맞는 줄이 버려지고 전체 승인이면 틀린 값이 지도에
   * 올라갑니다.
   *
   * 무엇을 반영할지는 저장된 제안에서 고릅니다. 보낸 키를 그대로 쓰면 이
   * 제안에 없는 속성을 건드릴 수 있습니다.
   */
  const asked = readKeys(input.applyKeys);
  const selected = pick(edit.changes, asked);

  /*
   * 지금 값 위에 얹습니다.
   *
   * 큐가 담아준 값이 아니라 방금 읽은 값입니다. 그래야 카드를 열어둔 사이에
   * 누가 먼저 고친 줄을 stale로 걸러냅니다.
   */
  const { attributes, applied, stale } = applyAttributeChanges(place.attributes, selected);

  /*
   * 승인은 언제나 확인 시각을 새로 고칩니다.
   *
   * 뭘 고쳤든 안 고쳤든, 누군가 가서 보고 왔다는 사실은 같습니다. 고친
   * 제출도 나머지 칸을 그대로 뒀다는 점에서 확인이고, "다 맞아요"는 그
   * 확인만 있는 경우입니다.
   *
   * 이 줄이 patch를 늘 비어 있지 않게 만듭니다. 확인만 있는 제출은 바꿀
   * 속성이 없어서, 이게 없으면 updatePlace를 아예 안 부르고 "반영할 게
   * 없었어요"로 끝납니다 -- 확인이 통째로 버려집니다.
   */
  const patch: Record<string, unknown> = { facts_checked_at: now };
  if (applied.length > 0) patch.attributes = attributes;

  /*
   * 링크는 바꾸는 것이 아니라 더하는 것입니다.
   *
   * 지금 목록을 통째로 갈아끼우면, 제안이 줄 서 있는 동안 다른 경로로 붙은
   * 링크가 조용히 사라집니다. 같은 주소가 이미 있으면 아무것도 하지 않습니다 --
   * 두 사람이 같은 릴스를 제보하는 일은 충분히 흔합니다.
   */
  const addedLink = edit.link ? readLink(edit.link) : null;
  const alreadyThere = addedLink
    ? place.links.some((existing) => existing.url === addedLink.url)
    : true;
  if (addedLink && !alreadyThere) {
    // 붙이려는 것에만 썸네일을 받습니다. 이미 달려 있던 것은 승인할 때
    // 이미 받았습니다.
    const withThumb = deps.attachThumbs ? await deps.attachThumbs([addedLink]) : [addedLink];
    patch.links = [...place.links, ...withThumb];
  }

  /*
   * 분류 변경.
   *
   * 지금 분류가 이미 그것이면 보내지 않습니다. 바꿀 것이 없는데 patch에
   * 넣으면 아무 일도 안 하면서 updated_at만 움직입니다.
   */
  const movingCategory =
    input.applyCategory === true &&
    edit.newCategorySlug !== null &&
    edit.newCategorySlug !== place.categorySlug;
  if (movingCategory) patch.category_slug = edit.newCategorySlug;

  /*
   * 핀 이동.
   *
   * 분류와 같은 자리입니다 -- 관리자가 그 줄을 고른 경우에만, 그리고 지금
   * 자리와 실제로 다를 때만 보냅니다. 같은 자리로 보내면 아무 일도 안
   * 하면서 updated_at만 움직입니다.
   *
   * 서비스 지역 검사는 여기서 다시 하지 않습니다. 저장될 때 이미 지났고,
   * 이 값은 우리 데이터베이스에서 온 것이지 사용자가 방금 보낸 것이
   * 아닙니다. 여기서 걸러야 할 적대적 입력은 applyLocation 하나뿐인데
   * 그건 관리자만 지나는 길입니다.
   */
  const movingPin =
    input.applyLocation === true &&
    edit.location !== null &&
    (edit.location.lat !== place.location.lat || edit.location.lng !== place.location.lng);
  if (movingPin && edit.location) {
    patch.lat = edit.location.lat;
    patch.lng = edit.location.lng;
  }

  {
    const saved = await deps.updatePlace(placeId, patch);
    if (!saved.ok) {
      deps.log?.(saved.detail);
      /*
       * 제안의 상태를 바꾸지 않고 멈춥니다.
       *
       * 여기서 제안만 승인으로 넘기면 관리자는 반영된 줄 아는데 지도는
       * 그대로입니다. 다시 눌러 통째로 시도하는 편이 낫습니다.
       */
      return { status: 502, body: { message: '반영하지 못했어요. 다시 눌러주세요.' } };
    }

    /*
     * 아무 행도 안 바뀌었습니다.
     *
     * 반영은 지도에 올라가 있는 장소에만 합니다. 그 사이 장소가 내려갔으면
     * 여기로 옵니다. 실패로 다루지 않으면 제안이 승인으로 닫히는데 지도에는
     * 아무 일도 안 일어난 채 남습니다 -- 가장 조용한 실패입니다.
     */
    if (saved.changed === 0) return gone();
  }

  /*
   * 장소를 먼저 고치고 제안을 나중에 닫습니다.
   *
   * 순서가 중요합니다. 반대로 하면 제안은 처리됐는데 반영이 실패해서 아무도
   * 모르는 채 값이 안 바뀝니다. 이 순서라면 뒤가 실패해도 제안이 대기로
   * 남아 다시 누를 수 있고, 두 번 눌러도 안전합니다 -- 이미 반영된 줄은
   * 본 값이 안 맞아 stale로 걸러집니다.
   */
  const closed = await finish(deps, id, from, {
    status: 'approved',
    reviewed_at: now,
    review_note: null,
  });

  if (closed.status !== 200) return closed;

  return {
    status: 200,
    body: { message: describe(applied.length, stale.length, movingCategory) },
  };
}

/** 무엇을 반영했는지 말해줍니다. 눌렀는데 아무 말이 없으면 됐는지 알 수 없습니다. */
function describe(applied: number, stale: number, category: boolean): string {
  const lines = applied + (category ? 1 : 0);
  // 바꾼 것이 없어도 확인 시각은 새로 고쳐집니다. "아무 일도 안 했다"고
  // 말하면 관리자가 승인이 실패한 줄 압니다.
  if (lines === 0 && stale > 0) return '그새 값이 바뀌어서 확인한 날짜만 새로 고쳤어요.';
  if (lines === 0) return '확인한 날짜를 새로 고쳤어요.';
  if (stale > 0) {
    return `${lines}줄을 반영했어요. ${stale}줄은 그새 바뀌어서 건너뛰었어요.`;
  }
  return `${lines}줄을 반영했어요.`;
}

/**
 * 보낸 값을 "반영할 키" 묶음으로 좁힙니다.
 *
 * 아예 안 보냈으면 null입니다. 빈 배열과 구분해야 합니다 -- 빈 배열은 "한
 * 줄도 반영하지 마세요"라는 뜻이고, 없는 것은 "고르지 않았으니 전부"입니다.
 */
function readKeys(raw: unknown): Set<string> | null {
  if (!Array.isArray(raw)) return null;
  return new Set(raw.filter((item): item is string => typeof item === 'string'));
}

/** 저장된 제안에서 고른 것만 남깁니다. 보낸 키가 제안에 없으면 무시됩니다. */
function pick(changes: AttributeChanges, keys: Set<string> | null): AttributeChanges {
  if (keys === null) return changes;

  const selected: AttributeChanges = {};
  for (const [key, change] of Object.entries(changes)) {
    if (keys.has(key)) selected[key] = change;
  }
  return selected;
}

async function finish(
  deps: EditDecideDeps,
  id: string,
  from: PlaceStatus,
  patch: Record<string, unknown>,
): Promise<EditDecideResponse> {
  const result = await deps.updateEdit(id, from, patch);

  if (!result.ok) {
    deps.log?.(result.detail);
    return { status: 502, body: { message: '저장하지 못했어요. 잠시 뒤 다시 눌러주세요.' } };
  }

  /*
   * 아무 행도 바뀌지 않았습니다.
   *
   * 실패가 아니라 "네가 본 상태가 아니다"라는 답입니다. 판정한 뒤 뒤로가기로
   * 캐시된 목록이 뜨고 거기서 같은 카드를 다시 누를 때 여기로 옵니다.
   */
  if (result.changed === 0) {
    return { status: 409, body: { message: '이 건은 이미 처리했어요.' } };
  }

  return { status: 200, body: { message: '처리했어요.' } };
}

/** 반영할 장소가 지도에 없습니다. 제안은 대기로 남겨 다시 볼 수 있게 합니다. */
function gone(): EditDecideResponse {
  return { status: 409, body: { message: '그 장소가 지금 지도에 없어요. 장소 줄을 먼저 봐주세요.' } };
}

function bad(message: string): EditDecideResponse {
  return { status: 400, body: { message } };
}
