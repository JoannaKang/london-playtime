import type { AttributeValue } from './attributeValue';
import type { Coordinates, PlaceStatus } from './place';
import type { AttributeChange, AttributeChanges } from './placeEdit';

/**
 * 관리자 줄에 서 있는 정정 제안.
 *
 * review.ts의 QueuedReview와 같은 자리입니다. 화면과 서버가 이 모양을 같이
 * 써야 한쪽만 바뀌었을 때 조용히 어긋나지 않습니다.
 *
 * ---- 왜 지금 값을 함께 싣는가 ----
 *
 * 카드는 세 값을 나란히 보여줘야 합니다.
 *
 *   본 값     제안한 사람이 화면에서 본 것 (changes[key].from)
 *   바꾸자    그 사람이 고른 것          (changes[key].to)
 *   지금 값   장소에 실제로 들어 있는 것 (place.attributes[key])
 *
 * 앞의 둘은 제안에 들어 있지만 지금 값은 장소를 읽어야 압니다. 화면이 따로
 * 부르게 하면 카드를 넘길 때마다 요청이 나가고, 그 사이 표가 빈 칸으로
 * 보입니다. 무엇보다 "그새 누가 먼저 고쳤다"를 알아보려면 셋이 한 화면에
 * 같이 있어야 합니다.
 */

export interface EditPlaceContext {
  /** 없을 수 있습니다. 장소가 사라졌으면 제안도 함께 지워지지만, 조회가 늦을 수 있습니다. */
  name?: string;
  categorySlug: string;
  attributes: Record<string, AttributeValue>;
  /** 지금 핀 자리. 오래된 데이터베이스에는 조회 컬럼이 없을 수 있습니다. */
  location?: Coordinates;
}

export interface QueuedEdit {
  id: string;
  placeId: string;
  /** 판정 시점의 장소. 제안과 나란히 놓고 그새 바뀐 것을 알아봅니다. */
  place: EditPlaceContext;
  changes: AttributeChanges;
  /** 분류를 바꾸자는 제안. 그대로면 없습니다. */
  newCategorySlug?: string;
  closed: boolean;
  /** 바꾸는 것 없이 "다 맞아요"라고만 한 제출인지. */
  confirmed: boolean;
  /** 이 장소에 더하자는 링크. 없으면 없습니다. */
  link?: string;
  /** 옮기자는 핀 자리. 그대로면 없습니다. */
  location?: Coordinates;
  /** 왜 그렇게 아는지. 속성만 고친 제안에는 없습니다. */
  note?: string;
  status: PlaceStatus;
  createdAt: string;
  /** 언제 판정했는지. 아직 대기 중이면 없습니다. */
  reviewedAt?: string;
  /** 왜 거절했는지. 승인했거나 대기 중이면 없습니다. */
  reviewNote?: string;
}

/**
 * 판정할 때 필요한 제안의 알맹이.
 *
 * 장소 맥락이 없습니다. 판정 경로는 장소를 따로, 그것도 판정 직전에 다시
 * 읽기 때문입니다 -- 큐가 담아준 스냅숏으로 반영하면 그 사이의 변경을
 * 덮어씁니다.
 */
export interface StoredEdit {
  changes: AttributeChanges;
  /** 더하자는 링크. 없으면 null입니다. */
  link: string | null;
  newCategorySlug: string | null;
  closed: boolean;
  /** "가봤는데 다 맞아요". 바꾸는 것 없이 확인 시각만 새로 고칩니다. */
  confirmed: boolean;
  /** 옮기자는 핀 자리. 없으면 null입니다. 위경도는 짝으로만 옵니다. */
  location: Coordinates | null;
}

/**
 * 제안의 알맹이만 읽습니다.
 *
 * toEdit과 이 함수가 changes 좁히는 규칙을 같이 씁니다. 두 벌로 두면 화면이
 * 그린 줄과 서버가 반영하는 줄이 어긋납니다 -- 그게 어긋나면 관리자가 본
 * 것과 다른 값이 지도에 올라갑니다.
 */
export function toStoredEdit(raw: unknown): StoredEdit | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const row = raw as Record<string, unknown>;

  return {
    changes: readChanges(row.changes),
    link: text(row.link),
    newCategorySlug: text(row.category_slug),
    closed: row.closed === true,
    confirmed: row.confirmed === true,
    location: readLocation(row.lat, row.lng),
  };
}

/**
 * 좌표를 읽습니다. 둘 다 숫자일 때만 값입니다.
 *
 * 하나만 숫자인 행은 버립니다. 데이터베이스에 짝 검사가 걸려 있어서
 * 정상 경로로는 생기지 않지만, 여기서 통과시키면 반쪽 좌표가 지도에
 * 올라갑니다 -- 위도만 바뀐 장소는 정정이 아니라 사고입니다.
 */
function readLocation(lat: unknown, lng: unknown): Coordinates | null {
  if (typeof lat !== 'number' || typeof lng !== 'number') return null;
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  return { lat, lng };
}

const STATUSES: PlaceStatus[] = ['pending', 'approved', 'rejected'];

/**
 * 데이터베이스 행을 화면이 쓰는 모양으로 바꿉니다.
 *
 * 모양이 어긋난 행은 조용히 버립니다. 반쯤 채워진 것을 통과시키면 화면이
 * 아니라 데이터가 고장 납니다 -- 관리자가 승인을 누르는데 무엇이 반영되는지
 * 화면과 실제가 다를 수 있습니다.
 */
export function toEdit(raw: unknown): QueuedEdit | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const row = raw as Record<string, unknown>;

  const id = text(row.id);
  const placeId = text(row.place_id);
  if (!id || !placeId) return null;

  const status = STATUSES.find((candidate) => candidate === row.status);
  // 화면이 모르는 상태를 통과시키면 판정된 제안이 안 된 것처럼 다뤄집니다.
  if (!status) return null;

  const place = context(row.places);
  // 지금 값을 모르면 판정할 수 없습니다. 무엇이 바뀌는지 보여줄 수 없는
  // 카드를 그리느니 줄에서 빼는 편이 낫습니다.
  if (!place) return null;

  const stored = toStoredEdit(row);
  if (!stored) return null;

  const { changes, newCategorySlug, closed, confirmed, link, location } = stored;
  const note = text(row.note);

  /*
   * 아무것도 안 바뀌는 제안은 줄에 세우지 않습니다.
   *
   * 서버가 받을 때 막지만, 그 검사가 생기기 전에 들어온 행이나 손으로 넣은
   * 행이 있을 수 있습니다. 관리자가 빈 카드를 넘기는 일은 없어야 합니다.
   */
  // 링크만 더하는 제안도, 핀만 옮기는 제안도 할 말이 있는 제안입니다.
  if (
    Object.keys(changes).length === 0 &&
    !newCategorySlug &&
    !closed &&
    !confirmed &&
    !link &&
    !location
  ) {
    return null;
  }

  return {
    id,
    placeId,
    place,
    changes,
    ...(newCategorySlug ? { newCategorySlug } : {}),
    closed,
    confirmed,
    ...(link ? { link } : {}),
    ...(location ? { location } : {}),
    ...(note ? { note } : {}),
    status,
    createdAt: text(row.created_at) ?? '',
    ...(text(row.reviewed_at) ? { reviewedAt: row.reviewed_at as string } : {}),
    ...(text(row.review_note) ? { reviewNote: row.review_note as string } : {}),
  };
}

/** 여러 행을 한 번에. 모양이 어긋난 것은 조용히 빠집니다. */
export function toEdits(raw: unknown): QueuedEdit[] {
  if (!Array.isArray(raw)) return [];
  return raw.map(toEdit).filter((edit): edit is QueuedEdit => edit !== null);
}

/**
 * 함께 가져온 장소를 꺼냅니다.
 *
 * 조회가 places를 함께 가져오면 PostgREST가 중첩 묶음으로 담아줍니다.
 * 분류가 없으면 없는 것으로 봅니다 -- 어느 속성을 쓸 수 있는지가 분류에
 * 달려 있어서, 모르면 표를 그릴 수 없습니다.
 */
function context(raw: unknown): EditPlaceContext | null {
  if (typeof raw !== 'object' || raw === null) return null;

  const { name, category_slug, attributes, lat, lng } = raw as Record<string, unknown>;
  const categorySlug = text(category_slug);
  if (!categorySlug) return null;

  return {
    ...(text(name) ? { name: name as string } : {}),
    categorySlug,
    attributes: values(attributes),
    // 지금 자리. 핀 이동 제안을 나란히 놓고 얼마나 옮기는지 보여줍니다.
    ...(readLocation(lat, lng) ? { location: readLocation(lat, lng) as Coordinates } : {}),
  };
}

/**
 * 제안 묶음을 좁힙니다. 이상한 항목만 빠지고 나머지는 남습니다.
 *
 * 여기서는 통째로 버리지 않습니다. 서버가 받을 때 이미 통째로 걸렀고, 지금
 * 이상한 것이 섞여 있다면 저장된 뒤에 정의가 바뀐 경우입니다. 그 한 줄
 * 때문에 나머지 성한 제안까지 판정할 수 없게 되면 안 됩니다.
 */
function readChanges(raw: unknown): AttributeChanges {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return {};

  const changes: AttributeChanges = {};

  for (const [key, item] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof item !== 'object' || item === null || Array.isArray(item)) continue;

    const { from, to } = item as Record<string, unknown>;
    // 없는 것과 null은 다릅니다. null은 "모름으로 되돌려주세요"라는 값이라
    // 살려야 하고, 아예 없는 것은 무슨 뜻인지 알 수 없어 버립니다.
    if (from === undefined || to === undefined) continue;

    changes[key] = { from: value(from), to: value(to) } satisfies AttributeChange;
  }

  return changes;
}

/** 저장된 속성 묶음. 값이 아닌 것은 빠집니다. */
function values(raw: unknown): Record<string, AttributeValue> {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return {};

  const found: Record<string, AttributeValue> = {};
  for (const [key, item] of Object.entries(raw as Record<string, unknown>)) {
    const narrowed = value(item);
    if (narrowed !== null) found[key] = narrowed;
  }

  return found;
}

/** 값 하나를 좁힙니다. 값이 아니면 null -- 화면에서는 "모름"으로 읽힙니다. */
function value(raw: unknown): AttributeValue | null {
  if (typeof raw === 'string' || typeof raw === 'number' || typeof raw === 'boolean') return raw;
  if (Array.isArray(raw) && raw.every((item) => typeof item === 'string')) return raw;
  return null;
}

/** 빈 문자열은 없는 것으로 봅니다. */
function text(raw: unknown): string | null {
  return typeof raw === 'string' && raw.length > 0 ? raw : null;
}
