import { checkAdmin, readAdminConfig } from '../_adminAuth.js';
import { handleRevise } from '../_adminRevise.js';
import { readSupabaseConfig, selectPlaces, updatePlace } from '../_supabase.js';

/**
 * POST /api/admin/revise — 대기 중인 제출의 내용을 고칩니다.
 *
 * 껍데기입니다. 인증을 지나고 판단을 부르는 일만 합니다.
 *
 * 승인 줄에 선 장소의 내용을 바꿀 수 있는 유일한 문입니다. 공개 키에는
 * 쓰기 권한이 없어서 브라우저가 직접 바꾸는 길은 막혀 있고, 비밀 키는
 * 접근 규칙을 건너뛰므로 여기서 막지 않으면 아무 데서도 막히지 않습니다.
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
      console.error('[고치기] 환경변수가 없습니다.');
      return send(response, 503, '지금은 고칠 수 없어요. 잠시 뒤 다시 눌러주세요.');
    }

    // 본문보다 먼저 확인합니다. 관리자가 아니면 우리가 무엇을 어떻게
    // 읽는지 알려줄 이유가 없습니다.
    const admin = await checkAdmin(adminConfig, header(request, 'authorization'));
    if (!admin.ok) return send(response, admin.status, admin.message);

    const outcome = await handleRevise(await readBody(request), {
      /*
       * 대기 중인 것만 찾습니다.
       *
       * 판정이 끝난 장소는 여기서 null이 되어 409로 끝납니다. 조건을
       * 갱신에도 한 번 더 싣는 것과 겹치는데, 겹치는 채로 둡니다 --
       * 조회와 갱신 사이에 판정이 끝나는 창이 남기 때문입니다.
       */
      loadLocation: async (id) => {
        const found = await selectPlaces(
          supabaseConfig,
          `select=lat,lng&id=eq.${encodeURIComponent(id)}&status=eq.pending&limit=1`,
        );
        if (!found.ok) {
          console.error('[고치기] 핀 조회 실패', found.detail);
          return null;
        }
        return readLocation(found.rows);
      },
      update: (id, from, patch) => updatePlace(supabaseConfig, id, from, patch),
      log: (detail) => console.error('[고치기] 저장 실패', detail),
    });

    response.status(outcome.status).json(outcome.body);
  } catch (error) {
    // 응답 없이 끝나면 관리자는 고쳐진 건지 아닌지 알 수 없습니다.
    console.error('[고치기] 처리 중 예외', error);
    send(response, 500, '문제가 생겼어요. 잠시 뒤 다시 눌러주세요.');
  }
}

/**
 * 지금 핀 자리.
 *
 * lat/lng는 not null이라 정상 경로로는 늘 옵니다. 그래도 확인합니다 --
 * 없는 값을 0으로 메우면 아프리카 앞바다와 비교하게 되고, 그러면 핀을
 * 안 건드린 수정에서도 대조해둔 주소가 지워집니다.
 */
function readLocation(rows: unknown) {
  if (!Array.isArray(rows) || rows.length === 0) return null;
  const { lat, lng } = rows[0] as Record<string, unknown>;
  if (typeof lat !== 'number' || typeof lng !== 'number') return null;
  return { lat, lng };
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
