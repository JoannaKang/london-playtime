import { checkAdmin, readAdminConfig } from '../_adminAuth.js';
import { probeInstagram } from '../_linkPreview.js';

/**
 * GET /api/admin/preview?url=<인스타 게시물 주소>
 *
 * 껍데기입니다. 인증을 지나고 정찰 함수를 부르는 일만 합니다.
 *
 * 관리자 뒤에 두는 이유가 둘입니다. 남의 주소를 우리 서버가 열어보는 첫
 * 경로라 아무나 시킬 수 있으면 안 되고, 응답을 다듬지 않고 그대로 올리기
 * 때문입니다. 인스타가 무엇을 돌려주는지 봐야 다음을 정할 수 있는데,
 * 그건 곧 우리가 손대지 않은 남의 문장이 화면에 뜬다는 뜻입니다.
 *
 * 정찰이 끝나면 이 경로는 지웁니다. 남겨두면 쓰는 데 없는 문이 하나 남습니다.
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
      return send(response, 405, '이 주소로는 볼 수 없어요.');
    }

    const adminConfig = readAdminConfig(process.env);
    if (!adminConfig) {
      console.error('[정찰] 환경변수가 없습니다.');
      return send(response, 503, '지금은 열 수 없어요. 잠시 뒤 다시 열어주세요.');
    }

    const admin = await checkAdmin(adminConfig, header(request, 'authorization'));
    if (!admin.ok) return send(response, admin.status, admin.message);

    const outcome = await probeInstagram(param(request, 'url'), {
      fetch: globalThis.fetch,
      log: (detail) => console.error('[정찰] oEmbed 실패', detail),
    });

    response.status(outcome.status).json(outcome.body);
  } catch (error) {
    console.error('[정찰] 처리 중 예외', error);
    send(response, 500, '문제가 생겼어요. 잠시 뒤 다시 열어주세요.');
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

function send(response: ApiResponse, status: number, message: string): void {
  response.status(status).json({ message });
}
