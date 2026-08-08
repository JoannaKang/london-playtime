import { cleanupPhotos } from '../_cleanupPhotos.js';
import { PENDING_BUCKET } from '../_photoUpload.js';
import { listPendingPhotos, readSupabaseConfig, removePhotos, selectReviews } from '../_supabase.js';

/**
 * GET /api/cron/cleanup — 버려진 대기 사진을 하루 한 번 쓸어냅니다.
 *
 * 껍데기입니다. 문을 지키고 배선을 꽂는 일만 하고, 무엇을 지울지는 전부
 * _cleanupPhotos.ts와 _sweepPhotos.ts가 정합니다. 그쪽은 서버 없이
 * 테스트됩니다.
 *
 * Vercel의 크론이 부릅니다(vercel.json). Hobby에서는 하루 한 번이 최대라
 * 그 이상으로 잡으면 배포가 거절됩니다. 부르는 시각은 지정한 시간 안에서
 * Vercel이 알아서 고릅니다.
 *
 * ---- 이 주소는 인터넷에 열려 있습니다 ----
 *
 * 크론이 부른다고 해서 크론만 부를 수 있는 것이 아닙니다. 누구나 이 주소를
 * 칠 수 있고, 그때마다 저장소를 훑고 파일을 지우는 일이 돕니다. 그래서
 * 비밀을 맞춰봅니다.
 *
 * 비밀이 설정돼 있지 않으면 아무도 통과시키지 않습니다. 열어두는 쪽으로
 * 기울면 환경변수를 빠뜨린 날이 곧 아무나 삭제를 돌릴 수 있는 날이 됩니다.
 */

interface ApiRequest {
  method?: string;
  headers?: Record<string, string | string[] | undefined>;
}

interface ApiResponse {
  status(code: number): ApiResponse;
  json(payload: unknown): void;
}

/**
 * 한 번에 살펴볼 후기 수.
 *
 * 이만큼 돌아오면 "더 있을 수 있다"로 보고 쓸기를 건너뜁니다. 후기가 이
 * 수를 넘기면 쪽을 넘겨 읽도록 고쳐야 합니다 -- 그때까지는 아무것도 안
 * 지우는 쪽으로 멈춰 서고, 그건 안전한 방향의 고장입니다.
 */
const REVIEW_LIMIT = 1000;

export default async function handler(request: ApiRequest, response: ApiResponse) {
  try {
    if (request.method !== 'GET') {
      return send(response, 405, '이 주소로는 보낼 수 없어요.');
    }

    const secret = process.env.CRON_SECRET;
    if (!secret) {
      console.error('[청소] CRON_SECRET이 없습니다. 아무도 통과시키지 않습니다.');
      return send(response, 503, '지금은 돌릴 수 없어요.');
    }

    if (header(request, 'authorization') !== `Bearer ${secret}`) {
      return send(response, 401, '권한이 없어요.');
    }

    const config = readSupabaseConfig(process.env);
    if (!config) {
      console.error('[청소] Supabase 환경변수가 없습니다.');
      return send(response, 503, '지금은 돌릴 수 없어요.');
    }

    const outcome = await cleanupPhotos({
      list: () => listPendingPhotos(config, PENDING_BUCKET),
      loadReferenced: async () => {
        const found = await selectReviews(config, `select=photos&limit=${REVIEW_LIMIT}`);
        if (!found.ok) return found;

        const rows = found.rows;
        const count = Array.isArray(rows) ? rows.length : 0;
        return { ok: true, rows, truncated: count >= REVIEW_LIMIT };
      },
      remove: (paths) => removePhotos(config, PENDING_BUCKET, paths),
      now: new Date(),
      // 사유는 서버 로그에만 남깁니다. 버킷 이름과 키 설정이 들어 있습니다.
      log: (detail) => console.error('[청소]', detail),
    });

    // 몇 개를 봤고 몇 개를 지웠는지는 남깁니다. 이 함수는 아무도 안 보는
    // 시각에 도는데, 로그가 없으면 돌았는지조차 알 수 없습니다.
    console.log('[청소]', JSON.stringify(outcome.body));

    response.status(outcome.status).json(outcome.body);
  } catch (error) {
    console.error('[청소] 처리 중 예외', error);
    send(response, 500, '문제가 생겼어요.');
  }
}

function header(request: ApiRequest, name: string): string | undefined {
  const raw = request.headers?.[name];
  return Array.isArray(raw) ? raw[0] : raw;
}

function send(response: ApiResponse, status: number, message: string): void {
  response.status(status).json({ message });
}
