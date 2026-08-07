import type { AttributeValue } from '../src/shared/attributeValue';
import type { Coordinates } from '../src/shared/place';
import {
  sameValue,
  type AttributeChanges,
  type PlaceEditDraft,
} from '../src/shared/placeEdit.js';
import { readLink } from '../src/shared/placeLink.js';
import { isInsideServiceArea, SERVICE_RADIUS_KM } from '../src/shared/serviceArea.js';
import { checkProse, MAX_PROSE } from '../src/shared/proseText.js';
import { INITIAL_ATTRIBUTES, INITIAL_CATEGORIES } from '../src/shared/taxonomy.js';
import { validateAttributes } from '../src/shared/validateAttributes.js';
import type { InsertResult } from './_supabase';

/**
 * 정정 제안 한 건을 받아 저장할지 정합니다.
 *
 * _submitPlace, _submitReview와 같은 자리이고 같은 이유로 순수 함수입니다.
 * 화면이 이미 검증했지만 여기서 다시 합니다 -- 익명 제출은 적대적 입력이고,
 * 폼을 거치지 않고 curl로 바로 때리는 길이 언제나 열려 있습니다.
 *
 * status는 클라이언트가 정하지 못합니다. 보내는 값에 그 자리를 만들지 않고,
 * 저장은 항상 승인 대기로 들어갑니다. 승인 전에는 places가 한 글자도 바뀌지
 * 않으므로 지도는 그대로입니다.
 */

/** 데이터베이스에 넣을 모양. status와 시각은 DB 기본값이 정합니다. */
export interface EditRow {
  place_id: string;
  changes: AttributeChanges;
  category_slug: string | null;
  closed: boolean;
  confirmed: boolean;
  note: string | null;
  /**
   * 더하자는 링크. 없으면 null입니다.
   *
   * changes에 넣지 않는 이유는 그것이 "본 값 → 바꾸자"의 짝이기 때문입니다.
   * 링크는 대개 없던 것을 새로 붙이는 일이라 본 값이 빈칸이고, 무엇보다
   * changes의 값은 속성 정의를 거쳐 검증되는데 링크는 정의가 없습니다.
   */
  link: string | null;
  /**
   * 옮기자는 핀 자리. 없으면 둘 다 null입니다.
   *
   * 짝으로만 움직입니다. 하나만 채워 보내는 길을 두면 언젠가 위도만 바뀐
   * 장소가 생기는데, 그건 정정이 아니라 사고입니다. 데이터베이스에도 같은
   * 검사가 걸려 있습니다(11_edit_location.sql).
   */
  lat: number | null;
  lng: number | null;
}

export interface SubmitEditResponse {
  status: number;
  body: { message: string };
}

export interface SubmitEditDeps {
  insert: (row: EditRow) => Promise<InsertResult>;
  /** 실패 사유를 남깁니다. 사용자에게는 보내지 않습니다. */
  log?: (detail: string) => void;
}

export async function handleSubmitEdit(
  raw: unknown,
  deps: SubmitEditDeps,
): Promise<SubmitEditResponse> {
  const draft = readDraft(raw);
  if (!draft) return bad('보낸 내용을 읽지 못했어요.');

  if (!draft.placeId) return bad('어느 장소인지 알 수 없어요.');

  /*
   * 카테고리와 속성 정의를 시드에서 읽습니다.
   *
   * _submitPlace와 같습니다. 진실의 출처는 원래 DB 문서인데 아직 그 테이블이
   * 없어서, 정의를 바꾸면 배포가 함께 필요합니다. 테이블이 생기면 이 두 줄이
   * 조회로 바뀝니다.
   */
  const slugs = new Set(INITIAL_CATEGORIES.map((category) => category.slug));

  /*
   * 본 카테고리를 모르면 속성을 검증할 수 없습니다.
   *
   * 같은 키라도 카테고리에 따라 쓸 수 있고 없고가 갈립니다. 아무 값이나
   * 넣고 통과시키면 그 판단을 건너뛰게 됩니다.
   */
  if (!slugs.has(draft.categorySlug)) return bad('어느 장소인지 알 수 없어요.');

  /*
   * 바꾸자는 카테고리가 지금과 같으면 제안이 아닙니다.
   *
   * 폼에서 골랐다가 되돌린 흔적입니다. 그대로 두면 "카테고리: 카페 → 카페"
   * 라는 빈 줄이 관리자 카드에 뜹니다.
   */
  const newSlug =
    draft.newCategorySlug && draft.newCategorySlug !== draft.categorySlug
      ? draft.newCategorySlug
      : null;
  if (newSlug !== null && !slugs.has(newSlug)) return bad('그 분류는 고를 수 없어요.');

  const changes = readChanges(draft.changes, draft.categorySlug);
  if (changes === null) return bad('고친 내용을 다시 확인해주세요.');

  const closed = draft.closed === true;
  const note = draft.note ?? '';

  /*
   * "가봤는데 다 맞아요".
   *
   * 뭔가 바꾼 제출에는 붙이지 않습니다. 고치면서 나머지를 그대로 뒀다는
   * 것 자체가 이미 확인이고, 승인하면 어차피 확인 시각이 새로 고쳐집니다.
   * 두 뜻을 한 행에 담으면 관리자 카드가 "무엇을 판정하는 중인가"를
   * 두 갈래로 물어야 합니다.
   */
  const confirmed = draft.confirmed === true && !closed;

  /*
   * 폐업 신고에만 근거를 요구합니다.
   *
   * 승인하면 지도에서 내려가는, 되돌리기 비싼 판정이라서요. 반대로 속성
   * 하나 고치는 데 문장을 요구하면 아무도 정정하지 않습니다 -- 그건 관리자가
   * 지도에서 확인할 수 있는 종류의 사실입니다.
   */
  const problem = checkProse(note);
  if (closed && (problem === 'empty' || problem === 'short')) {
    return bad('문을 닫았다는 걸 어떻게 아셨는지 한 줄 적어주세요.');
  }
  if (note && problem === 'long') return bad(`너무 길어요. ${MAX_PROSE}자까지 돼요.`);
  // 갈 곳을 알려줍니다. 이제 링크를 넣을 칸이 따로 있습니다.
  if (note && problem === 'link') return bad('링크는 아래 「링크」 칸에 넣어주세요.');

  /*
   * 링크는 선택입니다. 적었을 때만 검사합니다.
   *
   * readLink가 다듬은 값을 저장합니다. 검사한 값과 저장하는 값이 갈리면
   * 통과한 주소가 다른 주소로 저장됩니다.
   */
  const link = draft.link ? readLink(draft.link) : null;
  if (draft.link && !link) return bad('https:// 로 시작하는 주소를 넣어주세요.');

  /*
   * 옮기자는 핀 자리. 선택입니다.
   *
   * 등록 경로가 validateDraft에서 받는 것과 같은 검사를 여기서도 받습니다.
   * 익명 제출이라 폼을 거치지 않고 curl로 바로 오는 길이 늘 열려 있고,
   * 여기가 새면 런던 밖에 핀이 찍힙니다. 검사를 한쪽에만 두면 두 경로가
   * 조용히 어긋납니다.
   */
  const location = readCoordinates(draft.location);
  if (draft.location !== undefined && !location) return bad('핀 자리를 다시 확인해주세요.');
  if (location && !isInsideServiceArea(location)) {
    return bad(`런던에서 ${SERVICE_RADIUS_KM}km 안의 장소만 등록할 수 있어요.`);
  }

  /*
   * 아무 말도 없는 제출은 받지 않습니다.
   *
   * 확인은 "아무것도 안 바꿈"이지만 아무 말도 안 한 것은 아닙니다. 그래서
   * 여기 함께 셉니다 -- 빼면 확인 제출이 통째로 거절됩니다.
   */
  if (
    Object.keys(changes).length === 0 &&
    newSlug === null &&
    !closed &&
    !confirmed &&
    // 링크만 더하는 제출도 할 말이 있는 제출입니다.
    !link &&
    // 핀만 옮기자는 제출도 마찬가지입니다.
    !location
  ) {
    return bad('바뀐 내용이 없어요.');
  }

  const result = await deps.insert({
    place_id: draft.placeId,
    changes,
    category_slug: newSlug,
    closed,
    confirmed,
    note: note || null,
    link: link?.url ?? null,
    lat: location?.lat ?? null,
    lng: location?.lng ?? null,
  });

  if (!result.ok) {
    deps.log?.(result.detail);
    /*
     * 사유를 그대로 전하지 않습니다. 컬럼 이름과 제약 조건 이름이 들어 있어
     * 데이터베이스 구조를 알려주게 됩니다. 없는 장소에 보낸 경우도 여기로
     * 오는데, 그 사실을 알려주면 어떤 id가 있는지 하나씩 떠볼 수 있는
     * 창구가 됩니다.
     */
    return { status: 502, body: { message: '보내지 못했어요. 잠시 뒤 다시 보내주세요.' } };
  }

  return { status: 201, body: { message: '보냈어요.' } };
}

/** 바깥 껍데기만 봅니다. 안쪽 값은 아래에서 하나씩 검사합니다. */
function readDraft(raw: unknown): PlaceEditDraft | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null;

  const input = raw as Record<string, unknown>;
  if (typeof input.changes !== 'object' || input.changes === null || Array.isArray(input.changes)) {
    return null;
  }

  return {
    placeId: text(input.placeId),
    categorySlug: text(input.categorySlug),
    changes: input.changes as AttributeChanges,
    ...(typeof input.newCategorySlug === 'string'
      ? { newCategorySlug: input.newCategorySlug }
      : {}),
    closed: input.closed === true,
    confirmed: input.confirmed === true,
    note: text(input.note),
    link: text(input.link),
    /*
     * 좁히지 않고 그대로 넘깁니다.
     *
     * 여기서 좌표 모양까지 검사하면 "안 보냈다"와 "이상하게 보냈다"가
     * 둘 다 없는 값이 되어 구별할 수 없습니다. 앞은 지나가야 하고 뒤는
     * 거절해야 하는데, 같은 자리에서 두 뜻을 잃으면 잘못 보낸 사람에게
     * 아무 말도 못 하고 조용히 무시하게 됩니다.
     */
    ...(input.location !== undefined ? { location: input.location as never } : {}),
  };
}

function text(raw: unknown): string {
  // 앞뒤 공백은 여기서 텁니다. 검사한 값과 저장하는 값이 같아야 합니다.
  return typeof raw === 'string' ? raw.trim() : '';
}

/**
 * 제안 묶음을 좁힙니다. 하나라도 이상하면 null입니다.
 *
 * 이상한 것만 조용히 빼지 않습니다. 세 칸을 고쳤는데 두 칸만 올라가면 무엇이
 * 빠졌는지 알 수 없고, 알았을 때는 이미 보낸 뒤입니다. _submitReview가 사진을
 * 다루는 것과 같은 규칙입니다.
 *
 * 값 검증은 validateAttributes에 맡깁니다. 정의에 없는 키, 정의에 안 맞는 값,
 * 이 카테고리에 못 쓰는 속성이 거기서 걸립니다. 여기서 또 판단하면 신규 제출과
 * 정정이 서로 다른 규칙을 갖게 됩니다.
 */
function readChanges(raw: AttributeChanges, categorySlug: string): AttributeChanges | null {
  const froms: Record<string, unknown> = {};
  const tos: Record<string, unknown> = {};
  const seen: string[] = [];

  for (const [key, change] of Object.entries(raw)) {
    if (typeof change !== 'object' || change === null || Array.isArray(change)) return null;

    const { from, to } = change as unknown as Record<string, unknown>;

    /*
     * 없는 것과 null은 다릅니다. null은 "모름으로 되돌려주세요"라는 값이고,
     * 없는 것은 무슨 뜻인지 알 수 없습니다.
     *
     * 활성 속성에서는 아래 validateAttributes가 어차피 undefined를 거절해서
     * 이 줄이 없어도 결과가 같습니다. 갈리는 것은 비활성 속성 하나뿐입니다 --
     * 그쪽은 오류 없이 조용히 버려지므로, 이 줄이 없으면 망가진 키가 섞인
     * 요청이 나머지만 저장된 채 201로 돌아갑니다. 시드에 비활성 속성이
     * 없어서 테스트로 못 박지는 못했습니다.
     */
    if (from === undefined || to === undefined) return null;

    if (from !== null) froms[key] = from;
    if (to !== null) tos[key] = to;
    seen.push(key);
  }

  const fromResult = validateAttributes(froms, INITIAL_ATTRIBUTES, categorySlug);
  const toResult = validateAttributes(tos, INITIAL_ATTRIBUTES, categorySlug);
  if (fromResult.errors.length > 0 || toResult.errors.length > 0) return null;

  const changes: AttributeChanges = {};

  for (const key of seen) {
    const from = pick(fromResult.values, key);
    const to = pick(toResult.values, key);

    /*
     * 바꾸자는 값이 본 값과 같으면 제안이 아닙니다.
     *
     * applyAttributeChanges도 같은 것을 버리지만 거기는 승인 시점입니다.
     * 여기서 버려야 "빈 제안"인지 아닌지를 지금 판정할 수 있습니다.
     */
    if (sameValue(from, to)) continue;

    changes[key] = { from, to };
  }

  return changes;
}

/**
 * 검증을 통과한 값을 꺼냅니다. 없으면 null입니다.
 *
 * 비활성 속성은 validateAttributes가 오류 없이 조용히 버립니다. 그래서 키가
 * 있었는데 결과에 없을 수 있고, 그건 "값이 없다"로 읽는 것이 맞습니다.
 */
function pick(values: Record<string, AttributeValue>, key: string): AttributeValue | null {
  return key in values ? values[key] : null;
}

/**
 * 좌표를 읽습니다. 숫자 둘이 아니면 null입니다.
 *
 * _submitPlace의 같은 이름 함수와 짝입니다. 두 경로가 좌표를 다르게 읽으면
 * 한쪽으로 들어온 값이 다른 쪽에서는 통과합니다.
 */
function readCoordinates(raw: unknown): Coordinates | null {
  if (typeof raw !== 'object' || raw === null) return null;

  const { lat, lng } = raw as { lat?: unknown; lng?: unknown };
  if (typeof lat !== 'number' || typeof lng !== 'number') return null;
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;

  return { lat, lng };
}

function bad(message: string): SubmitEditResponse {
  return { status: 400, body: { message } };
}
