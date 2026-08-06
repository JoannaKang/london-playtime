import { toReviews, type QueuedReview } from '../src/shared/review.js';
import type { SelectResult } from './_supabase.js';

/**
 * 관리자가 볼 후기 줄을 가져옵니다.
 *
 * _adminQueue와 같은 자리이고 같은 규칙입니다. pending은 오래 기다린 것부터,
 * reviewed는 최근 처리한 것부터입니다.
 *
 * 장소 줄과 합치지 않고 따로 둡니다. 둘은 판정할 것이 달라서 카드 모양이
 * 다르고, 한 응답에 섞어 보내면 화면이 무엇이 무엇인지 다시 갈라야 합니다.
 * 관리자가 보는 큐는 하나지만, 그 하나를 만드는 것은 화면의 일입니다.
 */

const LIMIT = 50;
const REVIEWED_LIMIT = 20;

export type QueueKind = 'pending' | 'reviewed';

export interface ReviewQueueResponse {
  status: number;
  body: { reviews?: QueuedReview[]; message?: string };
}

export interface ReviewQueueDeps {
  select: (query: string) => Promise<SelectResult>;
  /** 대기 사진을 볼 수 있는 주소. 못 만들면 빈 문자열로 둡니다. */
  signView: (path: string) => Promise<string | null>;
  log?: (detail: string) => void;
}

export async function handleReviewQueue(
  kind: QueueKind,
  deps: ReviewQueueDeps,
): Promise<ReviewQueueResponse> {
  const result = await deps.select(queryFor(kind));

  if (!result.ok) {
    deps.log?.(result.detail);
    // 사유를 그대로 전하지 않습니다. 관리자 화면이라도 브라우저에 남고,
    // 컬럼 이름과 제약 조건 이름이 들어 있습니다.
    return { status: 502, body: { message: '목록을 가져오지 못했어요.' } };
  }

  const reviews = toReviews(result.rows);
  const context = contextByReview(result.rows);

  /*
   * 사진 주소를 여기서 만듭니다.
   *
   * 화면이 만들 수 없습니다 -- 비공개 버킷이라 서명이 필요하고, 서명은 비밀
   * 키로만 됩니다. 카드마다 따로 부르게 하면 관리자가 카드를 넘길 때마다
   * 요청이 나가고, 그 사이 사진이 빈 칸으로 보입니다.
   */
  const withUrls: QueuedReview[] = [];
  for (const review of reviews) {
    const photoUrls: string[] = [];
    for (const photo of review.photos) {
      photoUrls.push((await deps.signView(photo.path)) ?? '');
    }
    withUrls.push({ ...review, photoUrls, ...(context.get(review.id) ?? {}) });
  }

  return { status: 200, body: { reviews: withUrls } };
}

/** 후기에 붙여 보낼 장소 쪽 맥락. 둘 다 없을 수 있습니다. */
type PlaceContext = { placeName?: string; placeSummary?: string };

/**
 * 장소 이름과 추천 이유를 행에서 꺼냅니다.
 *
 * 조회가 places를 함께 가져오면 PostgREST가 중첩 묶음으로 담아줍니다.
 * toReviews는 후기 칸만 보므로 여기서 따로 훑습니다.
 *
 * 빈 값은 아예 담지 않습니다. summary는 기본값이 빈 문자열이라 없는 장소도
 * 칸은 있는데, 그걸 그대로 보내면 화면이 빈 인용 상자를 그립니다.
 */
function contextByReview(rows: unknown): Map<string, PlaceContext> {
  const found = new Map<string, PlaceContext>();
  if (!Array.isArray(rows)) return found;

  for (const row of rows) {
    if (typeof row !== 'object' || row === null) continue;
    const { id, places } = row as { id?: unknown; places?: unknown };
    if (typeof id !== 'string') continue;
    if (typeof places !== 'object' || places === null) continue;

    const { name, summary } = places as { name?: unknown; summary?: unknown };
    found.set(id, { ...text('placeName', name), ...text('placeSummary', summary) });
  }

  return found;
}

/** 값이 쓸 만할 때만 키를 만듭니다. undefined를 넣으면 없는 것과 구분되지 않습니다. */
function text<K extends keyof PlaceContext>(key: K, value: unknown): PlaceContext {
  return typeof value === 'string' && value.length > 0 ? { [key]: value } : {};
}

/**
 * 무엇을 어떤 순서로 가져올지.
 *
 * 장소 이름과 추천 이유를 함께 가져옵니다. 글만 떼어놓고 보면 "여기 그늘이
 * 없어요"가 광고인지 사실인지 판정할 수 없습니다.
 */
function queryFor(kind: QueueKind): string {
  const columns =
    'id,place_id,body,photos,status,created_at,reviewed_at,review_note,places(name,summary)';

  if (kind === 'reviewed') {
    return [
      `select=${columns}`,
      'status=in.(approved,rejected)',
      'reviewed_at=not.is.null',
      'order=reviewed_at.desc',
      `limit=${REVIEWED_LIMIT}`,
    ].join('&');
  }

  // 완료 화면이 "보통 하루 안에요"라고 약속했으니 가장 오래 기다린 것이 앞에
  // 와야 그 약속이 지켜집니다.
  return [`select=${columns}`, 'status=eq.pending', 'order=created_at.asc', `limit=${LIMIT}`].join(
    '&',
  );
}

/** 주소에서 받은 값을 줄 이름으로 좁힙니다. 모르는 값은 pending으로 봅니다. */
export function readQueueKind(raw: unknown): QueueKind {
  return raw === 'reviewed' ? 'reviewed' : 'pending';
}
