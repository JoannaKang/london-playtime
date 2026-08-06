import { checkAdmin, readAdminConfig } from '../_adminAuth.js';
import { handleAdminSubmit } from '../_adminSubmit.js';
import { insertApprovedPlace, readSupabaseConfig, uploadPublicImage } from '../_supabase.js';
import { attachThumbs } from '../_attachThumbs.js';

/**
 * POST /api/admin/places — 관리자가 장소를 바로 지도에 올립니다.
 *
 * 껍데기입니다. 인증을 지나고 판단을 부르는 일만 합니다.
 *
 * 승인 줄을 건너뛰는 유일한 문입니다. 여기서 막지 않으면 아무 데서도 막히지
 * 않습니다 -- 비밀 키가 접근 규칙을 건너뛰기 때문입니다.
 *
 * /api/places와 따로 두는 이유가 있습니다. 익명 제출을 받는 그 경로에
 * "토큰이 있으면 승인" 갈래를 넣으면, 누구나 두드리는 함수 안에 승인 권한이
 * 들어앉습니다. 그러면 그 함수를 고칠 때마다 익명 요청이 그 갈래로 샐 수
 * 있는지를 매번 따져야 합니다. 문을 나누면 /api/places에는 승인이라는
 * 개념 자체가 없습니다.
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
      console.error('[직접등록] 환경변수가 없습니다.');
      return send(response, 503, '지금은 받을 수 없어요. 잠시 뒤 다시 보내주세요.');
    }

    /*
     * 본문보다 먼저 확인합니다.
     *
     * 관리자가 아니면 우리가 무엇을 어떻게 읽는지 알려줄 이유가 없습니다.
     * 검증 문구는 그 자체가 우리 규칙을 알려주는 정보입니다.
     */
    const admin = await checkAdmin(adminConfig, header(request, 'authorization'));
    if (!admin.ok) return send(response, admin.status, admin.message);

    const outcome = await handleAdminSubmit(await readBody(request), {
      insert: (row, now) => insertApprovedPlace(supabaseConfig, row, now),
      attachThumbs: (links) =>
        attachThumbs(links, {
          fetch: globalThis.fetch,
          upload: (path, bytes, contentType) =>
            uploadPublicImage(supabaseConfig, path, bytes, contentType),
          log: (detail) => console.error('[직접등록] 썸네일', detail),
        }),
      log: (detail) => console.error('[직접등록] 저장 실패', detail),
    });

    response.status(outcome.status).json(outcome.body);
  } catch (error) {
    console.error('[직접등록] 처리 중 예외', error);
    send(response, 500, '문제가 생겼어요. 잠시 뒤 다시 보내주세요.');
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
