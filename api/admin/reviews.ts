import { checkAdmin, readAdminConfig } from '../_adminAuth.js';
import { PENDING_BUCKET, PUBLIC_BUCKET } from '../_photoUpload.js';
import { handleReviewDecide } from '../_reviewDecide.js';
import { handleReviewQueue, readQueueKind } from '../_reviewQueue.js';
import {
  movePhotoBetweenBuckets,
  readSupabaseConfig,
  selectReviews,
  signPhotoView,
  updateReview,
} from '../_supabase.js';
import { toReview } from '../../src/shared/review.js';

/**
 * /api/admin/reviews — 후기 줄을 보고(GET) 판정합니다(POST).
 *
 * 껍데기입니다. 인증을 지나고 판단을 부르는 일만 합니다.
 *
 * 두 동작을 한 파일에 둡니다. 장소 쪽은 queue와 decide가 나뉘어 있는데,
 * 후기는 목록과 판정이 같은 자료(사진 경로)를 놓고 움직여서 나누면 규칙이
 * 두 곳에 흩어집니다. 함수 하나가 늘어나면 배포 단위도 하나 늘어납니다.
 *
 * 미승인 후기와 대기 사진이 나가는 유일한 문이라 관리자 확인이 가장 먼저입니다.
 * 접근 규칙(RLS)은 이 경로를 막지 못합니다 — 비밀 키가 규칙을 건너뛰기
 * 때문입니다. 여기서 막지 않으면 아무 데서도 막히지 않습니다.
 */

interface ApiRequest extends AsyncIterable<Buffer | string> {
  method?: string;
  headers?: Record<string, string | string[] | undefined>;
  query?: Record<string, string | string[] | undefined>;
  url?: string;
  body?: unknown;
}

interface ApiResponse {
  status(code: number): ApiResponse;
  json(payload: unknown): void;
}

export default async function handler(request: ApiRequest, response: ApiResponse) {
  try {
    const method = request.method;
    if (method !== 'GET' && method !== 'POST') {
      return send(response, 405, '이 주소로는 할 수 없어요.');
    }

    const adminConfig = readAdminConfig(process.env);
    const supabaseConfig = readSupabaseConfig(process.env);
    if (!adminConfig || !supabaseConfig) {
      console.error('[후기 승인] 환경변수가 없습니다.');
      return send(response, 503, '지금은 열 수 없어요. 잠시 뒤 다시 열어주세요.');
    }

    const admin = await checkAdmin(adminConfig, header(request, 'authorization'));
    if (!admin.ok) return send(response, admin.status, admin.message);

    if (method === 'GET') {
      const outcome = await handleReviewQueue(readQueueKind(param(request, 'status')), {
        select: (query) => selectReviews(supabaseConfig, query),
        signView: async (path) => {
          const signed = await signPhotoView(supabaseConfig, PENDING_BUCKET, path);
          if (signed.ok) return signed.url;
          console.error('[후기 승인] 사진 주소 실패', signed.detail);
          return null;
        },
        log: (detail) => console.error('[후기 승인] 조회 실패', detail),
      });

      return void response.status(outcome.status).json(outcome.body);
    }

    const outcome = await handleReviewDecide(await readBody(request), {
      load: async (id) => {
        const found = await selectReviews(
          supabaseConfig,
          `select=id,place_id,body,photos,status,created_at&id=eq.${encodeURIComponent(id)}&limit=1`,
        );
        if (!found.ok) {
          console.error('[후기 승인] 판정 대상 조회 실패', found.detail);
          return null;
        }
        return Array.isArray(found.rows) ? toReview(found.rows[0]) : null;
      },
      update: (id, from, patch) => updateReview(supabaseConfig, id, from, patch),
      movePhoto: (path, direction) =>
        direction === 'publish'
          ? movePhotoBetweenBuckets(supabaseConfig, PENDING_BUCKET, PUBLIC_BUCKET, path)
          : movePhotoBetweenBuckets(supabaseConfig, PUBLIC_BUCKET, PENDING_BUCKET, path),
      log: (detail) => console.error('[후기 승인] 판정 실패', detail),
    });

    response.status(outcome.status).json(outcome.body);
  } catch (error) {
    // 응답 없이 끝나면 관리자는 이유 없는 500 페이지만 봅니다.
    console.error('[후기 승인] 처리 중 예외', error);
    send(response, 500, '문제가 생겼어요. 잠시 뒤 다시 해주세요.');
  }
}

/** 헤더는 런타임에 따라 배열로 올 수 있습니다. */
function header(request: ApiRequest, name: string): string | undefined {
  return first(request.headers?.[name]);
}

/**
 * 주소의 물음표 뒤 값.
 *
 * 런타임이 미리 풀어주면 그것을 쓰고, 아니면 주소에서 직접 읽습니다.
 * 어느 쪽인지 가정하지 않습니다 — 그 가정 하나가 틀려서 함수가 통째로
 * 죽는 일을 이미 겪었습니다.
 */
function param(request: ApiRequest, name: string): string | undefined {
  const ready = first(request.query?.[name]);
  if (ready !== undefined) return ready;

  const query = request.url?.split('?')[1];
  return query ? (new URLSearchParams(query).get(name) ?? undefined) : undefined;
}

function first(raw: string | string[] | undefined): string | undefined {
  return Array.isArray(raw) ? raw[0] : raw;
}

async function readBody(request: ApiRequest): Promise<unknown> {
  if (request.body !== undefined && request.body !== null) {
    return typeof request.body === 'string' ? parse(request.body) : request.body;
  }

  const chunks: string[] = [];
  for await (const chunk of request) chunks.push(chunk.toString());
  return parse(chunks.join(''));
}

function parse(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function send(response: ApiResponse, status: number, message: string): void {
  response.status(status).json({ message });
}
