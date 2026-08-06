import { checkAdmin, readAdminConfig } from '../_adminAuth.js';
import { handleEditQueue, readQueueKind } from '../_editQueue.js';
import { readSupabaseConfig, selectEdits } from '../_supabase.js';

/**
 * GET /api/admin/edits — 정정 제안 줄을 봅니다.
 *
 * 껍데기입니다. 인증을 지나고 판단을 부르는 일만 합니다.
 *
 * 판정(POST)은 아직 없습니다. 화면부터 만들고 다음에 잇습니다 -- 반영은
 * places를 실제로 고치는 일이라, 무엇이 반영되는지 눈으로 확인할 수 있는
 * 카드가 먼저 있어야 합니다.
 *
 * place_edits에는 공개 정책이 하나도 없어서 이 경로가 그 표를 볼 수 있는
 * 유일한 문입니다. 접근 규칙은 여기를 막지 못합니다 -- 비밀 키가 규칙을
 * 건너뛰기 때문입니다. 여기서 막지 않으면 아무 데서도 막히지 않습니다.
 */

interface ApiRequest {
  method?: string;
  headers?: Record<string, string | string[] | undefined>;
  query?: Record<string, string | string[] | undefined>;
  url?: string;
}

interface ApiResponse {
  status(code: number): ApiResponse;
  json(payload: unknown): void;
}

export default async function handler(request: ApiRequest, response: ApiResponse) {
  try {
    if (request.method !== 'GET') {
      return send(response, 405, '이 주소로는 할 수 없어요.');
    }

    const adminConfig = readAdminConfig(process.env);
    const supabaseConfig = readSupabaseConfig(process.env);
    if (!adminConfig || !supabaseConfig) {
      console.error('[정정 승인] 환경변수가 없습니다.');
      return send(response, 503, '지금은 열 수 없어요. 잠시 뒤 다시 열어주세요.');
    }

    const admin = await checkAdmin(adminConfig, header(request, 'authorization'));
    if (!admin.ok) return send(response, admin.status, admin.message);

    const outcome = await handleEditQueue(readQueueKind(param(request, 'status')), {
      select: (query) => selectEdits(supabaseConfig, query),
      log: (detail) => console.error('[정정 승인] 조회 실패', detail),
    });

    response.status(outcome.status).json(outcome.body);
  } catch (error) {
    // 응답 없이 끝나면 관리자는 이유 없는 500 페이지만 봅니다.
    console.error('[정정 승인] 처리 중 예외', error);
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
 * 어느 쪽인지 가정하지 않습니다 -- 그 가정 하나가 틀려서 함수가 통째로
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

function send(response: ApiResponse, status: number, message: string): void {
  response.status(status).json({ message });
}
