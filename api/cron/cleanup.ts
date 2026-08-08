import { cleanupPhotos } from '../_cleanupPhotos.js';
import { PENDING_BUCKET } from '../_photoUpload.js';
import { purgeOld } from '../_purgeOld.js';
import { SNAPSHOT_BUCKET, SNAPSHOT_LIMIT, takeSnapshot } from '../_snapshot.js';
import {
  deleteExpiredRows,
  listPendingPhotos,
  putObject,
  readSupabaseConfig,
  removePhotos,
  selectEdits,
  selectPlaces,
  selectReviews,
} from '../_supabase.js';

/**
 * GET /api/cron/cleanup — 하루 한 번 치웁니다.
 *
 * 세 가지를 순서대로 합니다.
 *
 *   1. 스냅샷을 찍고(_snapshot.ts)
 *   2. 보관 기간이 지난 제출을 지우고(_purgeOld.ts)
 *   3. 버려진 대기 사진을 쓸어냅니다(_cleanupPhotos.ts)
 *
 * 이유는 셋 다 다릅니다 -- 되돌릴 자리를 남기는 일, 개인정보처리방침이 한
 * 약속, 저장소를 지키는 일. 도는 시계가 하나뿐이라 한자리에 있을 뿐입니다.
 *
 * 껍데기입니다. 문을 지키고 배선을 꽂는 일만 하고, 무엇을 담고 무엇을
 * 지울지는 전부 저 세 파일이 정합니다. 그쪽은 서버 없이 테스트됩니다.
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

/** 스냅샷이 테이블마다 부를 곳. 이름과 조회를 한자리에서 묶습니다. */
const readers = {
  places: selectPlaces,
  place_reviews: selectReviews,
  place_edits: selectEdits,
} as const;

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

    const now = new Date();

    /*
     * 스냅샷이 맨 앞입니다.
     *
     * 지우고 나서 찍으면 방금 지운 것이 사본에 없습니다. 백업이 있는데
     * 정작 잃은 것만 안 담긴 상태가 되고, 그건 백업이 아닙니다.
     */
    const snapshot = await takeSnapshot({
      read: (table) => readers[table](config, `select=*&limit=${SNAPSHOT_LIMIT}`),
      write: (path, body) => putObject(config, SNAPSHOT_BUCKET, path, body, 'application/json'),
      now,
      log: (detail) => console.error('[청소]', detail),
    });

    /*
     * 그다음이 행, 마지막이 사진입니다.
     *
     * 보관 기간이 지난 후기를 지우면 그 후기의 사진은 그 순간 아무도
     * 가리키지 않는 파일이 됩니다. 이미 90일이 지났으니 나이 조건도 이미
     * 넘겼고, 그래서 같은 실행에서 함께 사라집니다. 반대로 하면 사진은
     * 한 번 더 도는 내일까지 남습니다.
     */
    const purged = await purgeOld({
      remove: (table, query) => deleteExpiredRows(config, table, query),
      now,
      log: (detail) => console.error('[청소]', detail),
    });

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
      now,
      // 사유는 서버 로그에만 남깁니다. 버킷 이름과 키 설정이 들어 있습니다.
      log: (detail) => console.error('[청소]', detail),
    });

    const body = {
      ...outcome.body,
      purged: purged.removed,
      snapshot: snapshot.ok ? snapshot.path : '실패',
    };

    // 몇 개를 봤고 몇 개를 지웠는지는 남깁니다. 이 함수는 아무도 안 보는
    // 시각에 도는데, 로그가 없으면 돌았는지조차 알 수 없습니다.
    console.log('[청소]', JSON.stringify(body));

    /*
     * 셋 중 하나라도 못 했으면 성공이 아닙니다.
     *
     * 보관 기간 삭제는 대외로 한 약속이고, 스냅샷은 못 찍은 날이 곧
     * 되돌릴 수 없는 날입니다. 200으로 덮으면 그런 날을 아무도 모릅니다.
     */
    const degraded = !purged.ok || !snapshot.ok;
    response.status(outcome.status === 200 && degraded ? 502 : outcome.status).json(body);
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
