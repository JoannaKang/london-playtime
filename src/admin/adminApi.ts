import { debugEnabled } from '../shared/debugMode';
import type { PlaceRecord } from '../shared/placeRow';
import type { QueuedEdit } from '../shared/placeEditRow';
import type { QueuedReview } from '../shared/review';
import type { ReviewNote } from '../shared/reviewNote';
import type { ProbeReport } from './LinkProbe';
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

export type ApiResult<T> =
  | { ok: true; value: T; /** ?debug일 때만. 서버가 무엇을 받았는지. */ debug?: unknown }
  | { ok: false; message: string; /** 다시 로그인해야 하는 상황인지. */ expired?: boolean };

export interface AdminApi {
  fetchQueue: (kind: 'pending' | 'reviewed') => Promise<ApiResult<PlaceRecord[]>>;
  decide: (input: DecideInput) => Promise<ApiResult<void>>;
  fetchReviews: (kind: 'pending' | 'reviewed') => Promise<ApiResult<QueuedReview[]>>;
  decideReview: (input: ReviewDecideInput) => Promise<ApiResult<void>>;
  fetchEdits: (kind: 'pending' | 'reviewed') => Promise<ApiResult<QueuedEdit[]>>;
  decideEdit: (input: EditDecideInput) => Promise<ApiResult<void>>;
  /** 링크 정찰. ?debug일 때만 화면에 나옵니다. 정찰이 끝나면 지웁니다. */
  probeLink: (url: string) => Promise<ApiResult<ProbeReport>>;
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
        if (response.status === 401 || response.status === 403) return expired();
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
        if (response.status === 401 || response.status === 403) return expired();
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
        if (response.status === 401 || response.status === 403) return expired();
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
        if (response.status === 401 || response.status === 403) return expired();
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
        if (response.status === 401 || response.status === 403) return expired();
        // 409는 "이 건은 이미 처리했어요"입니다. 서버가 준 문구를 그대로 씁니다.
        if (!response.ok) return { ok: false, message: await readMessage(response) };

        return { ok: true, value: undefined };
      } catch {
        return { ok: false, message: '연결이 끊겼어요. 다시 시도해주세요.' };
      }
    },

    async probeLink(url) {
      try {
        const response = await send(`/api/admin/preview?url=${encodeURIComponent(url)}`);
        if (!response) return expired();
        if (response.status === 401 || response.status === 403) return expired();
        if (!response.ok) return { ok: false, message: await readMessage(response) };

        // 다듬지 않고 그대로 올립니다. 무엇이 오는지 보는 것이 정찰의 전부입니다.
        return { ok: true, value: (await response.json()) as ProbeReport };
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
        if (response.status === 401 || response.status === 403) return expired();
        // 409는 "이 건은 이미 처리했어요"입니다. 서버가 준 문구를 그대로 씁니다.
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

/** 서버가 무엇이 문제인지 한국어로 알려주면 그대로 전합니다. */
async function readMessage(response: Response): Promise<string> {
  try {
    const body: unknown = await response.json();
    const message = (body as { message?: unknown })?.message;
    if (typeof message === 'string' && message.length > 0) return message;
  } catch {
    // 본문이 JSON이 아닙니다. 우리 서버가 만든 응답이 아닙니다.
  }
  return '문제가 생겼어요. 잠시 뒤 다시 시도해주세요.';
}
