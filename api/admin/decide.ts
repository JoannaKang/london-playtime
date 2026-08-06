import { checkAdmin, readAdminConfig } from '../_adminAuth.js';
import { handleDecide } from '../_adminDecide.js';
import { readSupabaseConfig, selectPlaces, updatePlace, uploadPublicImage } from '../_supabase.js';
import { attachThumbs } from '../_attachThumbs.js';
import { toPlaceLinks } from '../../src/shared/placeRow.js';

/**
 * POST /api/admin/decide — 판정 한 건을 저장합니다.
 *
 * 껍데기입니다. 인증을 지나고 판단을 부르는 일만 합니다.
 *
 * 장소의 상태를 바꿀 수 있는 유일한 문입니다. 공개 키에는 쓰기 권한이 없어서
 * 브라우저가 직접 바꾸는 길은 애초에 막혀 있고, 비밀 키는 접근 규칙을
 * 건너뛰므로 여기서 막지 않으면 아무 데서도 막히지 않습니다.
 */

interface ApiRequest extends AsyncIterable<Buffer | string> {
  method?: string;
  headers?: Record<string, string | string[] | undefined>;
  body?: unknown;
}

interface ApiResponse {
  status(code: number): ApiResponse;
  json(payload: unknown): void;
}

export default async function handler(request: ApiRequest, response: ApiResponse) {
  try {
    if (request.method !== 'POST') {
      return send(response, 405, '이 주소로는 보낼 수 없어요.');
    }

    const adminConfig = readAdminConfig(process.env);
    const supabaseConfig = readSupabaseConfig(process.env);
    if (!adminConfig || !supabaseConfig) {
      console.error('[판정] 환경변수가 없습니다.');
      return send(response, 503, '지금은 처리할 수 없어요. 잠시 뒤 다시 눌러주세요.');
    }

    const admin = await checkAdmin(adminConfig, header(request, 'authorization'));
    if (!admin.ok) return send(response, admin.status, admin.message);

    const outcome = await handleDecide(await readBody(request), {
      update: (id, from, patch) => updatePlace(supabaseConfig, id, from, patch),
      loadLinks: async (id) => {
        const found = await selectPlaces(
          supabaseConfig,
          `select=links&id=eq.${encodeURIComponent(id)}&limit=1`,
        );
        if (!found.ok) {
          console.error('[판정] 링크 조회 실패', found.detail);
          return [];
        }
        return toPlaceLinks((found.rows as { links?: unknown }[])[0]?.links);
      },
      attachThumbs: (links) =>
        attachThumbs(links, {
          fetch: globalThis.fetch,
          upload: (path, bytes, contentType) =>
            uploadPublicImage(supabaseConfig, path, bytes, contentType),
          log: (detail) => console.error('[판정] 썸네일', detail),
        }),
      log: (detail) => console.error('[판정] 저장 실패', detail),
    });

    response.status(outcome.status).json(outcome.body);
  } catch (error) {
    // 응답 없이 끝나면 관리자는 판정이 됐는지 안 됐는지 알 수 없습니다.
    console.error('[판정] 처리 중 예외', error);
    send(response, 500, '문제가 생겼어요. 잠시 뒤 다시 눌러주세요.');
  }
}

function header(request: ApiRequest, name: string): string | undefined {
  const raw = request.headers?.[name];
  return Array.isArray(raw) ? raw[0] : raw;
}

/** 런타임이 본문을 미리 풀어주는 경우와 아닌 경우를 둘 다 받습니다. */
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
