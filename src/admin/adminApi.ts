import { debugEnabled } from '../shared/debugMode';
import type { PlaceRecord } from '../shared/placeRow';
import type { QueuedEdit } from '../shared/placeEditRow';
import type { QueuedReview } from '../shared/review';
import type { ReviewNote } from '../shared/reviewNote';
import type { AdminSession, AuthConfig } from './adminSession';
import { refreshSession } from './adminSession';

/**
 * 관리자 화면이 서버 함수와 말하는 곳.
 *
 * 여기가 감추는 것이 둘입니다.
 *   1. 요청마다 토큰을 붙이는 일
 *   2. 토큰이 만료되면 갱신하고 한 번 더 시도하는 일
 *
 * 뒤의 것이 이 파일이 있는 진짜 이유입니다. 접근 토큰은 한 시간이면 만료되는데, 그때마다
 * 관리자를 로그인 화면으로 보내면 아무도 쓰지 않습니다. 화면은 이 사실을
 * 몰라도 됩니다 — 부르면 결과가 오거나 오류가 옵니다.
 */

export type Decision = 'approve' | 'reject' | 'undo';

export interface DecideInput {
  id: string;
  /** 내가 보고 있던 상태. 서버는 지금도 이것과 같을 때만 바꿉니다. */
  from: PlaceRecord['status'];
  decision: Decision;
  reason?: ReviewNote;
}

/** 후기 거절 사유. 장소와 목록이 다릅니다 — person이 있고 duplicate는 없습니다. */
export type ReviewRejectNote = 'spam' | 'person' | 'thin';

/** 정정 거절 사유. 사진이 없어 person이 없고, 그새 바뀐 경우가 따로 있습니다. */
export type EditRejectNote = 'spam' | 'wrong' | 'stale';

export interface EditDecideInput {
  id: string;
  /** 어느 장소를 고치는지. 서버가 그 행을 다시 읽어 반영합니다. */
  placeId: string;
  /** 내가 보고 있던 제안의 상태. 서버는 지금도 이것과 같을 때만 바꿉니다. */
  from: PlaceRecord['status'];
  /** 되돌리기가 없습니다. 승인이 places를 고치고 나면 되돌릴 수 없습니다. */
  decision: 'approve' | 'reject';
  reason?: EditRejectNote;
  /** 반영할 속성 키. 안 보내면 전부입니다. 빈 배열은 "한 줄도"입니다. */
  applyKeys?: string[];
  applyCategory?: boolean;
  /** 핀 이동을 함께 반영할지. 좌표 제안이 없으면 서버가 무시합니다. */
  applyLocation?: boolean;
}

export interface ReviewDecideInput {
  id: string;
  /** 내가 보고 있던 상태. 서버는 지금도 이것과 같을 때만 바꿉니다. */
  from: PlaceRecord['status'];
  decision: Decision;
  reason?: ReviewRejectNote;
  /**
   * 남길 사진의 경로. 안 보내면 전부 남깁니다.
   *
   * 빈 배열과 안 보내는 것이 다릅니다 — 빈 배열은 "다 빼주세요"고,
   * 없는 것은 "고르지 않았으니 전부"입니다.
   */
  keepPhotos?: string[];
}

/**
 * 승인 화면에서 고쳐 보내는 값.
 *
 * from이 없습니다. 판정과 달리 "내가 보고 있던 상태"를 고를 여지가 없어서
 * 서버가 pending으로 못 박고 있습니다 -- 승인된 장소를 고치는 길은 정정
 * 줄 하나입니다.
 *
 * status도 없습니다. 고치기와 승인은 다른 동작이고, 보낼 수 있게 두면
 * 언젠가 보냅니다.
 */
export interface ReviseInput {
  id: string;
  name: string;
  address: string;
  summary: string;
  lat: number;
  lng: number;
}

export type ApiResult<T> =
  | { ok: true; value: T; /** ?debug일 때만. 서버가 무엇을 받았는지. */ debug?: unknown }
  | { ok: false; message: string; /** 다시 로그인해야 하는 상황인지. */ expired?: boolean };

export interface AdminApi {
  fetchQueue: (kind: 'pending' | 'reviewed') => Promise<ApiResult<PlaceRecord[]>>;
  decide: (input: DecideInput) => Promise<ApiResult<void>>;
  revise: (input: ReviseInput) => Promise<ApiResult<void>>;
  fetchReviews: (kind: 'pending' | 'reviewed') => Promise<ApiResult<QueuedReview[]>>;
  decideReview: (input: ReviewDecideInput) => Promise<ApiResult<void>>;
  fetchEdits: (kind: 'pending' | 'reviewed') => Promise<ApiResult<QueuedEdit[]>>;
  decideEdit: (input: EditDecideInput) => Promise<ApiResult<void>>;
}

export interface AdminApiDeps {
  config: AuthConfig;
  session: AdminSession;
  /** 토큰이 갱신되면 알려줍니다. 화면이 새 토큰을 들고 있어야 다음 요청이 됩니다. */
  onSession: (session: AdminSession) => void;
}

export function createAdminApi({ config, session, onSession }: AdminApiDeps): AdminApi {
  // 갱신된 토큰을 이 안에서도 들고 있어야 이어지는 요청이 옛 토큰을 쓰지 않습니다.
  let current = session;

  /**
   * 부르고, 토큰이 만료됐으면 갱신해서 한 번만 더 부릅니다.
   *
   * 한 번만입니다. 갱신한 토큰으로도 401이면 갱신으로 풀릴 문제가 아니라서,
   * 계속 시도해봐야 서버만 두드립니다.
   */
  const send = async (path: string, init: RequestInit = {}): Promise<Response | null> => {
    const first = await fetch(path, withToken(init, current.accessToken));
    if (first.status !== 401) return first;

    const renewed = await refreshSession(config, current.refreshToken);
    if (!renewed) return null;

    current = renewed;
    onSession(renewed);
    return fetch(path, withToken(init, renewed.accessToken));
  };

  return {
    async fetchQueue(kind) {
      try {
        // 진단은 관리자만 지나는 문 뒤에 있습니다. 붙일 때만 서버가 담아줍니다.
        const response = await send(
          `/api/admin/queue?status=${kind}${debugEnabled() ? '&debug=1' : ''}`,
        );
        if (!response) return expired();
        if (response.status === 401 || response.status === 403) return refused(response);
        if (!response.ok) return { ok: false, message: await readMessage(response) };

        /*
         * 서버가 이미 화면이 쓰는 모양으로 바꿔서 보냅니다.
         *
         * 여기서 또 toPlaceRecords를 부르면 안 됩니다. 그 함수는 데이터베이스
         * 행(category_slug)을 기대하는데 서버가 보낸 것은 이미 categorySlug라,
         * 찾는 칸이 없어서 모든 행을 버립니다. 목록이 통째로 비어 "지금 볼 게
         * 없어요"가 뜹니다. 실제로 그렇게 배포됐습니다.
         *
         * 변환의 주인은 데이터베이스와 말하는 쪽입니다.
         */
        const body = (await response.json()) as { places?: unknown; debug?: unknown };
        const places = body?.places;
        return {
          ok: true,
          value: Array.isArray(places) ? (places as PlaceRecord[]) : [],
          debug: body?.debug,
        };
      } catch {
        return { ok: false, message: '연결이 끊겼어요. 다시 시도해주세요.' };
      }
    },

    async fetchEdits(kind) {
      try {
        const response = await send(`/api/admin/edits?status=${kind}`);
        if (!response) return expired();
        if (response.status === 401 || response.status === 403) return refused(response);
        if (!response.ok) return { ok: false, message: await readMessage(response) };

        // 서버가 이미 화면이 쓰는 모양으로 바꿔서 보냅니다. 여기서 다시
        // toEdits를 부르면 안 됩니다 -- 그 함수는 데이터베이스 행(place_id)을
        // 기대하는데 서버가 보낸 것은 이미 placeId라, 찾는 칸이 없어서 모든
        // 행을 버립니다. 장소 목록에서 실제로 그렇게 배포된 적이 있습니다.
        const body = (await response.json()) as { edits?: unknown };
        const edits = body?.edits;
        return { ok: true, value: Array.isArray(edits) ? (edits as QueuedEdit[]) : [] };
      } catch {
        return { ok: false, message: '연결이 끊겼어요. 다시 시도해주세요.' };
      }
    },

    async decideEdit(input) {
      try {
        const response = await send('/api/admin/edits', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(input),
        });
        if (!response) return expired();
        if (response.status === 401 || response.status === 403) return refused(response);
        // 409는 "이미 처리했어요" 또는 "그 장소가 지금 지도에 없어요"입니다.
        // 서버가 준 문구를 그대로 씁니다.
        if (!response.ok) return { ok: false, message: await readMessage(response) };

        return { ok: true, value: undefined };
      } catch {
        return { ok: false, message: '연결이 끊겼어요. 다시 시도해주세요.' };
      }
    },

    async fetchReviews(kind) {
      try {
        const response = await send(`/api/admin/reviews?status=${kind}`);
        if (!response) return expired();
        if (response.status === 401 || response.status === 403) return refused(response);
        if (!response.ok) return { ok: false, message: await readMessage(response) };

        /*
         * 서버가 이미 화면이 쓰는 모양으로 바꿔서 보냅니다. 여기서 다시
         * toReviews를 부르면 안 됩니다 — 그 함수는 데이터베이스 행(place_id)을
         * 기대하는데 서버가 보낸 것은 이미 placeId라, 찾는 칸이 없어서 모든
         * 행을 버립니다. 장소 목록에서 실제로 그렇게 배포된 적이 있습니다.
         */
        const body = (await response.json()) as { reviews?: unknown };
        const reviews = body?.reviews;
        return { ok: true, value: Array.isArray(reviews) ? (reviews as QueuedReview[]) : [] };
      } catch {
        return { ok: false, message: '연결이 끊겼어요. 다시 시도해주세요.' };
      }
    },

    async decideReview(input) {
      try {
        const response = await send('/api/admin/reviews', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(input),
        });
        if (!response) return expired();
        if (response.status === 401 || response.status === 403) return refused(response);
        // 409는 "이 건은 이미 처리했어요"입니다. 서버가 준 문구를 그대로 씁니다.
        if (!response.ok) return { ok: false, message: await readMessage(response) };

        return { ok: true, value: undefined };
      } catch {
        return { ok: false, message: '연결이 끊겼어요. 다시 시도해주세요.' };
      }
    },

    async decide(input) {
      try {
        const response = await send('/api/admin/decide', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(input),
        });
        if (!response) return expired();
        if (response.status === 401 || response.status === 403) return refused(response);
        // 409는 "이 건은 이미 처리했어요"입니다. 서버가 준 문구를 그대로 씁니다.
        if (!response.ok) return { ok: false, message: await readMessage(response) };

        return { ok: true, value: undefined };
      } catch {
        return { ok: false, message: '연결이 끊겼어요. 다시 시도해주세요.' };
      }
    },

    async revise(input) {
      try {
        const response = await send('/api/admin/revise', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(input),
        });
        if (!response) return expired();
        if (response.status === 401 || response.status === 403) return refused(response);
        /*
         * 400도 서버가 준 문구를 그대로 씁니다.
         *
         * 여기 오는 400은 등록 폼과 같은 검사에 걸린 것이라, 이미 사용자에게
         * 할 말로 쓰여 있습니다. 「문제가 생겼어요」로 덮으면 무엇을 고쳐야
         * 하는지가 사라집니다.
         */
        if (!response.ok) return { ok: false, message: await readMessage(response) };

        return { ok: true, value: undefined };
      } catch {
        return { ok: false, message: '연결이 끊겼어요. 다시 시도해주세요.' };
      }
    },
  };
}

function withToken(init: RequestInit, token: string): RequestInit {
  return { ...init, headers: { ...init.headers, authorization: `Bearer ${token}` } };
}

function expired(): ApiResult<never> {
  return { ok: false, message: '다시 로그인해 주세요.', expired: true };
}

/**
 * 막혔을 때 무엇이라고 답할지 정합니다.
 *
 * 403이 두 곳에서 옵니다. 우리 서버가 "관리자가 아니다"라고 답하는 것과,
 * Vercel 방화벽이 속도 제한에 걸린 요청을 잘라내는 것입니다. 방화벽 쪽까지
 * 만료로 읽으면 승인 화면을 빠르게 넘기던 관리자가 예고 없이 로그인 화면으로
 * 튕기고, 다시 로그인해도 같은 일이 반복됩니다. 원인이 속도 제한인 줄은
 * 짐작할 길이 없습니다.
 *
 * 본문이 둘을 가릅니다. 우리 서버는 어느 경로로 거절하든 {message}를 담은
 * JSON을 보내는데, 방화벽은 우리 코드에 닿기 전에 자르므로 그 모양일 수가
 * 없습니다.
 *
 * 401은 우리 서버만 보냅니다. 방화벽은 403으로 막습니다.
 */
async function refused(response: Response): Promise<ApiResult<never>> {
  if (response.status === 401) return expired();

  return (await ourMessage(response)) === null
    ? { ok: false, message: '너무 빠르게 여러 번 눌렀어요. 잠시 뒤 다시 해주세요.' }
    : expired();
}

/** 서버가 무엇이 문제인지 한국어로 알려주면 그대로 전합니다. */
async function readMessage(response: Response): Promise<string> {
  return (await ourMessage(response)) ?? '문제가 생겼어요. 잠시 뒤 다시 시도해주세요.';
}

/** 우리 서버가 만든 응답이면 그 문구, 아니면 null. */
async function ourMessage(response: Response): Promise<string | null> {
  try {
    const body: unknown = await response.json();
    const message = (body as { message?: unknown })?.message;
    return typeof message === 'string' && message.length > 0 ? message : null;
  } catch {
    // 본문이 JSON이 아닙니다. 우리 서버가 만든 응답이 아닙니다.
    return null;
  }
}
