import type { PlaceLink } from '../src/shared/placeLink.js';
import type { AttributeValue } from '../src/shared/attributeValue';
import type { EditRow } from './_submitEdit';
import type { PendingObject } from './_sweepPhotos';

/**
 * 서버에서만 쓰는 Supabase 접근 계층.
 *
 * 클라이언트 라이브러리를 쓰지 않고 REST를 직접 부릅니다. 행 하나 넣는 데
 * 필요한 것이 URL과 헤더 세 개뿐이라, 의존성을 하나 더 들이는 값이
 * 여기서는 나오지 않습니다.
 *
 * 이 파일은 브라우저 번들에 절대 들어가면 안 됩니다. api/ 아래에 두는 이유가
 * 그것입니다. Vercel은 이 디렉터리를 서버 함수로만 빌드합니다.
 */

/** 테이블 컬럼 이름 그대로입니다. 여기서만 snake_case를 씁니다. */
export interface PlaceRow {
  name: string;
  address: string;
  lat: number;
  lng: number;
  category_slug: string;
  summary: string;
  attributes: Record<string, AttributeValue>;
  /**
   * 릴스나 공식 페이지 주소. 안 적었으면 빈 배열입니다.
   *
   * 컬럼은 09_links.sql이 만듭니다. 그 SQL을 안 돌린 데이터베이스에
   * 넣으면 저장이 통째로 실패합니다.
   */
  links: PlaceLink[];
  /**
   * 제출 시점의 좌표를 거꾸로 주소로 바꾼 값.
   *
   * 승인 화면이 "적은 주소"와 나란히 놓고 대조합니다. 제출당 정확히 한 번만
   * 부르고 저장합니다. 승인 화면에서 매번 부르면 카드를 넘길 때마다 과금되고,
   * 관리자가 되돌아볼 때마다 또 나갑니다.
   */
  geocoded_address?: string;
}

export interface SupabaseConfig {
  url: string;
  secretKey: string;
}

export type InsertResult = { ok: true } | { ok: false; detail: string };

export type SelectResult = { ok: true; rows: unknown } | { ok: false; detail: string };

/** changed가 0이면 조건에 맞는 행이 없었다는 뜻입니다. 오류가 아닙니다. */
export type UpdateResult = { ok: true; changed: number } | { ok: false; detail: string };

/**
 * 환경변수에서 설정을 읽습니다. 하나라도 없으면 null입니다.
 *
 * 주소는 VITE_SUPABASE_URL을 그대로 씁니다. 어차피 공개되는 값이고,
 * 서버용으로 같은 값을 하나 더 두게 하면 언젠가 둘이 어긋납니다.
 * 비밀 키만은 VITE_가 붙지 않은 것을 씁니다 — 붙이는 순간 브라우저로
 * 나가고, 그 키는 모든 접근 규칙을 무시합니다.
 */
export function readSupabaseConfig(env: NodeJS.ProcessEnv): SupabaseConfig | null {
  const url = env.VITE_SUPABASE_URL;
  const secretKey = env.SUPABASE_SECRET_KEY;
  if (!url || !secretKey) return null;

  return { url: url.replace(/\/+$/, ''), secretKey };
}

/**
 * 제출 한 건을 넣습니다.
 *
 * id·status·시각은 담지 않습니다. 전부 데이터베이스 기본값이 정합니다.
 * 특히 status는 컬럼 기본값이 'pending'이라, 서버 코드가 실수해도 승인된
 * 상태로 들어갈 방법이 없습니다. 보내지 않는 것이 가장 강한 보장입니다.
 */
export async function insertPlace(
  config: SupabaseConfig,
  row: PlaceRow,
): Promise<InsertResult> {
  // PlaceRow에는 status 자리가 없습니다. 그대로 넘기므로 여기서 승인된
  // 상태가 실려 나갈 방법이 없습니다.
  return insertRow(config, row);
}

/** 두 경로가 함께 쓰는 실제 요청. 무엇을 담을지는 부르는 쪽이 정합니다. */
async function insertRow(config: SupabaseConfig, row: object): Promise<InsertResult> {
  try {
    const response = await fetch(`${config.url}/rest/v1/places`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        apikey: config.secretKey,
        authorization: `Bearer ${config.secretKey}`,
        // 넣은 행을 돌려받지 않습니다. 쓸 데가 없습니다.
        prefer: 'return=minimal',
      },
      body: JSON.stringify(row),
    });

    if (response.ok) return { ok: true };

    return { ok: false, detail: await readError(response) };
  } catch (error) {
    return { ok: false, detail: `요청 실패: ${describe(error)}` };
  }
}

/**
 * 관리자가 직접 넣는 장소. 승인 줄을 건너뜁니다.
 *
 * insertPlace와 따로 둡니다. 인자 하나로 갈래를 만들지 않는 이유가 있습니다 --
 * 그러면 익명 제출을 받는 함수 안에 "승인된 채로 넣는 길"이 생기고, 그
 * 인자가 어디서 오는지를 부르는 쪽마다 따라가 봐야 합니다. 함수를 나누면
 * 익명 경로는 이 코드에 닿을 방법이 아예 없습니다.
 *
 * 이 함수를 부르는 곳은 api/admin/ 아래뿐이어야 합니다. 그쪽은 전부
 * checkAdmin을 지나고, 그것이 이 경로의 유일한 문입니다.
 */
export async function insertApprovedPlace(
  config: SupabaseConfig,
  row: PlaceRow,
  now: string,
): Promise<InsertResult> {
  /*
   * 판정 시각을 함께 남깁니다. 없으면 "처리한 것" 목록에서 사라진 채
   * 지도에만 있는 장소가 됩니다 -- 관리자 화면에서 되돌릴 방법이 없어집니다.
   */
  return insertRow(config, { ...row, status: 'approved', reviewed_at: now });
}

/**
 * 방문 후기 한 건을 넣습니다.
 *
 * insertPlace와 같은 규칙입니다. id·status·시각을 담지 않으므로 승인된
 * 상태로 들어갈 방법이 없습니다. 보내지 않는 것이 가장 강한 보장입니다.
 *
 * 없는 장소에 붙이려 하면 외래키 제약에 걸려 여기서 실패합니다. 그 사실을
 * 부르는 쪽이 사용자에게 전하지 않는 것까지가 규칙입니다.
 */
export async function insertReview(
  config: SupabaseConfig,
  row: { place_id: string; body: string },
): Promise<InsertResult> {
  try {
    const response = await fetch(`${config.url}/rest/v1/place_reviews`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        apikey: config.secretKey,
        authorization: `Bearer ${config.secretKey}`,
        prefer: 'return=minimal',
      },
      body: JSON.stringify(row),
    });

    if (response.ok) return { ok: true };

    return { ok: false, detail: await readError(response) };
  } catch (error) {
    return { ok: false, detail: `요청 실패: ${describe(error)}` };
  }
}

/**
 * 정정 제안 한 건을 넣습니다.
 *
 * insertReview와 같은 규칙입니다. id·status·시각을 담지 않으므로 승인된
 * 상태로 들어갈 방법이 없습니다. 보내지 않는 것이 가장 강한 보장입니다.
 *
 * 없는 장소에 붙이려 하면 외래키 제약에 걸려 여기서 실패합니다. 그 사실을
 * 부르는 쪽이 사용자에게 전하지 않는 것까지가 규칙입니다.
 */
export async function insertEdit(
  config: SupabaseConfig,
  row: EditRow,
): Promise<InsertResult> {
  try {
    const response = await fetch(`${config.url}/rest/v1/place_edits`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        apikey: config.secretKey,
        authorization: `Bearer ${config.secretKey}`,
        prefer: 'return=minimal',
      },
      body: JSON.stringify(row),
    });

    if (response.ok) return { ok: true };

    return { ok: false, detail: await readError(response) };
  } catch (error) {
    return { ok: false, detail: `요청 실패: ${describe(error)}` };
  }
}

/**
 * 저장소에 한 번 올릴 수 있는 주소를 만듭니다.
 *
 * 비밀 키로 부릅니다. 돌려받은 주소에는 그 경로 하나에만 쓰는 토큰이 들어
 * 있어서, 브라우저에 건네도 다른 자리를 건드릴 수 없습니다.
 *
 * 토큰은 접근 규칙을 보지 않습니다. 그래서 익명에게 저장소 쓰기 규칙을 열어둘
 * 필요가 없고, 열어두면 오히려 토큰 없이 올리는 길이 함께 생깁니다.
 */
export async function signPhotoUpload(
  config: SupabaseConfig,
  bucket: string,
  path: string,
): Promise<{ ok: true; url: string } | { ok: false; detail: string; status?: number }> {
  try {
    const response = await fetch(
      `${config.url}/storage/v1/object/upload/sign/${bucket}/${path}`,
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          apikey: config.secretKey,
          authorization: `Bearer ${config.secretKey}`,
        },
        /*
         * 빈 묶음이라도 본문을 보냅니다.
         *
         * content-type만 json이라고 해놓고 본문을 안 보내면 저장소가 읽을
         * 것이 없다고 거절합니다. supabase의 클라이언트도 여기에 빈 묶음을
         * 실어 보냅니다.
         */
        body: '{}',
      },
    );

    if (!response.ok) {
      return { ok: false, detail: await readError(response), status: response.status };
    }

    const payload: unknown = await response.json();
    const signed = typeof payload === 'object' && payload !== null ? (payload as { url?: unknown }).url : null;

    /*
     * 돌려주는 값은 /object/upload/sign/... 처럼 앞이 잘린 경로입니다.
     * 브라우저가 바로 쓸 수 있도록 여기서 전체 주소로 만듭니다. 화면이
     * 조립하게 두면 Supabase 주소가 화면 코드에도 박힙니다.
     */
    if (typeof signed !== 'string' || signed.length === 0) {
      return { ok: false, detail: `서명 주소를 받지 못했습니다: ${JSON.stringify(payload)}` };
    }

    return { ok: true, url: `${config.url}/storage/v1${signed.startsWith('/') ? '' : '/'}${signed}` };
  } catch (error) {
    return { ok: false, detail: `요청 실패: ${describe(error)}` };
  }
}

/**
 * 정정 제안을 조회합니다.
 *
 * place_edits에는 공개 읽기 정책이 아예 없어서, 이 경로 말고는 아무도 못
 * 봅니다. 비밀 키가 그 규칙을 건너뜁니다 -- 부르기 전에 반드시 관리자인지
 * 확인하세요.
 */
export async function selectEdits(config: SupabaseConfig, query: string): Promise<SelectResult> {
  try {
    const response = await fetch(`${config.url}/rest/v1/place_edits?${query}`, {
      headers: {
        apikey: config.secretKey,
        authorization: `Bearer ${config.secretKey}`,
      },
    });

    if (!response.ok) return { ok: false, detail: await readError(response) };

    return { ok: true, rows: await response.json() };
  } catch (error) {
    return { ok: false, detail: `요청 실패: ${describe(error)}` };
  }
}

/**
 * 정정 제안 한 건의 상태를 바꿉니다.
 *
 * updatePlace와 같은 관용구입니다 -- 지금 상태가 from일 때만 바꾸고, 바뀐
 * 행을 돌려받아 셉니다. 0이면 실패가 아니라 "네가 본 상태가 아니다"입니다.
 */
export async function updateEdit(
  config: SupabaseConfig,
  id: string,
  from: string,
  patch: Record<string, unknown>,
): Promise<UpdateResult> {
  const query = `id=eq.${encodeURIComponent(id)}&status=eq.${encodeURIComponent(from)}`;

  try {
    const response = await fetch(`${config.url}/rest/v1/place_edits?${query}`, {
      method: 'PATCH',
      headers: {
        'content-type': 'application/json',
        apikey: config.secretKey,
        authorization: `Bearer ${config.secretKey}`,
        prefer: 'return=representation',
      },
      body: JSON.stringify(patch),
    });

    if (!response.ok) return { ok: false, detail: await readError(response) };

    const rows: unknown = await response.json();
    return { ok: true, changed: Array.isArray(rows) ? rows.length : 0 };
  } catch (error) {
    return { ok: false, detail: `요청 실패: ${describe(error)}` };
  }
}

/**
 * 후기를 조회합니다.
 *
 * 비밀 키를 쓰므로 접근 규칙을 건너뜁니다. 즉 미승인 후기도 보입니다.
 * 이 함수를 부르기 전에 반드시 관리자인지 확인하세요. 지도가 쓰는 공개
 * 조회는 이 경로가 아니라 브라우저가 공개 키로 직접 가져갑니다.
 */
export async function selectReviews(
  config: SupabaseConfig,
  query: string,
): Promise<SelectResult> {
  try {
    const response = await fetch(`${config.url}/rest/v1/place_reviews?${query}`, {
      headers: {
        apikey: config.secretKey,
        authorization: `Bearer ${config.secretKey}`,
      },
    });

    if (!response.ok) return { ok: false, detail: await readError(response) };

    return { ok: true, rows: await response.json() };
  } catch (error) {
    return { ok: false, detail: `요청 실패: ${describe(error)}` };
  }
}

/**
 * 후기 한 건의 상태를 바꿉니다.
 *
 * updatePlace와 같은 규칙입니다. 지금 상태가 from일 때만 바꾸고, 바뀐 행
 * 수를 세어 돌려줍니다. 그래야 "이미 처리한 건"을 구분할 수 있습니다.
 */
export async function updateReview(
  config: SupabaseConfig,
  id: string,
  from: string,
  patch: Record<string, unknown>,
): Promise<UpdateResult> {
  try {
    const query = `id=eq.${encodeURIComponent(id)}&status=eq.${encodeURIComponent(from)}`;
    const response = await fetch(`${config.url}/rest/v1/place_reviews?${query}`, {
      method: 'PATCH',
      headers: {
        'content-type': 'application/json',
        apikey: config.secretKey,
        authorization: `Bearer ${config.secretKey}`,
        // 바뀐 행을 돌려받아야 몇 건이 바뀌었는지 셀 수 있습니다.
        prefer: 'return=representation',
      },
      body: JSON.stringify(patch),
    });

    if (!response.ok) return { ok: false, detail: await readError(response) };

    const rows: unknown = await response.json();
    return { ok: true, changed: Array.isArray(rows) ? rows.length : 0 };
  } catch (error) {
    return { ok: false, detail: `요청 실패: ${describe(error)}` };
  }
}

/**
 * 대기 버킷의 파일을 전부 훑습니다.
 *
 * 저장소의 목록은 한 층씩만 보여줍니다. 우리 경로가 `2026-08/uuid.jpg`라
 * 뿌리를 물어보면 파일이 아니라 달 폴더가 돌아옵니다. 그래서 두 번 돕니다 --
 * 뿌리에서 폴더를 얻고, 폴더마다 파일을 얻습니다. 달은 한 해에 열두 개씩만
 * 느니 바깥 고리는 늘 짧습니다.
 *
 * 폴더와 파일은 id로 가립니다. 폴더 자리는 실제 행이 아니라서 id가 없습니다.
 */
export async function listPendingPhotos(
  config: SupabaseConfig,
  bucket: string,
): Promise<{ ok: true; objects: PendingObject[] } | { ok: false; detail: string }> {
  const root = await listOnce(config, bucket, '', 0);
  if (!root.ok) return root;

  const objects: PendingObject[] = [];

  for (const entry of root.entries) {
    // 뿌리에 바로 놓인 파일도 담습니다. 우리가 만드는 모양은 아니지만,
    // 안 담으면 그런 파일은 영영 안 지워집니다.
    if (entry.id) {
      objects.push({ path: entry.name, createdAt: entry.created_at });
      continue;
    }

    for (let page = 0; page < MAX_PAGES; page += 1) {
      const listed = await listOnce(config, bucket, entry.name, page * LIST_PAGE);
      if (!listed.ok) return listed;

      for (const file of listed.entries) {
        if (file.id) objects.push({ path: `${entry.name}/${file.name}`, createdAt: file.created_at });
      }

      // 한 쪽을 다 못 채웠으면 마지막입니다.
      if (listed.entries.length < LIST_PAGE) break;
    }
  }

  return { ok: true, objects };
}

/**
 * 보관 기간이 지난 행을 지웁니다. 되돌릴 수 없습니다.
 *
 * 이름에 목적을 박아둡니다. 아무 행이나 지우는 일반 함수가 아니라 보관
 * 기간을 지키는 한 가지 일만 하는 함수라, 아래 빗장이 그 이름에 어울립니다.
 *
 * ---- 왜 조건을 다시 보는가 ----
 *
 * 조건 없는 DELETE는 테이블을 통째로 비웁니다. PostgREST는 그것을 막아주지
 * 않고, 그 순간 사용자가 쓴 글이 전부 사라집니다. 조건은 purgeQuery가
 * 만들지만, 만드는 쪽이 한 번 틀리면 그것으로 끝인 일에는 받는 쪽도
 * 확인하는 편이 낫습니다. 두 곳이 동시에 틀려야 사고가 납니다.
 */
export async function deleteExpiredRows(
  config: SupabaseConfig,
  table: string,
  query: string,
): Promise<{ ok: true; removed: number } | { ok: false; detail: string }> {
  if (!query.includes('status=neq.') || !query.includes('created_at=lt.')) {
    return { ok: false, detail: `조건이 빠진 삭제는 보내지 않습니다: ${query}` };
  }

  try {
    const response = await fetch(`${config.url}/rest/v1/${table}?${query}`, {
      method: 'DELETE',
      headers: {
        apikey: config.secretKey,
        authorization: `Bearer ${config.secretKey}`,
        // 지운 행을 돌려받아야 몇 줄이 지워졌는지 셀 수 있습니다.
        prefer: 'return=representation',
      },
    });

    if (!response.ok) return { ok: false, detail: await readError(response) };

    const rows: unknown = await response.json();
    return { ok: true, removed: Array.isArray(rows) ? rows.length : 0 };
  } catch (error) {
    return { ok: false, detail: `요청 실패: ${describe(error)}` };
  }
}

/**
 * 파일을 지웁니다. 되돌릴 수 없습니다.
 *
 * 무엇을 지울지는 여기서 정하지 않습니다. 부르는 쪽이 pickExpired로 고른
 * 목록을 그대로 넘깁니다 -- 판단과 실행을 붙여두면 판단을 시험해 볼 방법이
 * 없어지고, 시험하지 못한 채로 도는 삭제 코드는 언젠가 한 번 크게 틀립니다.
 *
 * 빈 목록이면 부르지 않습니다. 저장소가 "아무것도 안 지정한 삭제"를 어떻게
 * 읽는지에 우리 안전을 맡길 이유가 없습니다.
 */
export async function removePhotos(
  config: SupabaseConfig,
  bucket: string,
  paths: string[],
): Promise<{ ok: true; removed: number } | { ok: false; detail: string }> {
  if (paths.length === 0) return { ok: true, removed: 0 };

  try {
    const response = await fetch(`${config.url}/storage/v1/object/${bucket}`, {
      method: 'DELETE',
      headers: {
        'content-type': 'application/json',
        apikey: config.secretKey,
        authorization: `Bearer ${config.secretKey}`,
      },
      body: JSON.stringify({ prefixes: paths }),
    });

    if (!response.ok) return { ok: false, detail: await readError(response) };

    // 실제로 지워진 것을 돌려줍니다. 보낸 수와 다를 수 있습니다 -- 그새
    // 다른 경로로 옮겨졌거나 이미 없는 것이 섞이면 그렇습니다.
    const rows: unknown = await response.json();
    return { ok: true, removed: Array.isArray(rows) ? rows.length : 0 };
  } catch (error) {
    return { ok: false, detail: `요청 실패: ${describe(error)}` };
  }
}

/** 한 쪽에 몇 개까지. 저장소가 받는 최대에 맞춥니다. */
const LIST_PAGE = 1000;

/** 한 폴더에서 볼 최대 쪽수. 끝없는 고리를 막습니다. */
const MAX_PAGES = 20;

interface ListEntry {
  name: string;
  /** 폴더 자리는 실제 행이 아니라 비어 있습니다. */
  id?: string | null;
  created_at?: string | null;
}

async function listOnce(
  config: SupabaseConfig,
  bucket: string,
  prefix: string,
  offset: number,
): Promise<{ ok: true; entries: ListEntry[] } | { ok: false; detail: string }> {
  try {
    const response = await fetch(`${config.url}/storage/v1/object/list/${bucket}`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        apikey: config.secretKey,
        authorization: `Bearer ${config.secretKey}`,
      },
      body: JSON.stringify({ prefix, limit: LIST_PAGE, offset }),
    });

    if (!response.ok) return { ok: false, detail: await readError(response) };

    const rows: unknown = await response.json();
    return { ok: true, entries: Array.isArray(rows) ? (rows as ListEntry[]) : [] };
  } catch (error) {
    return { ok: false, detail: `요청 실패: ${describe(error)}` };
  }
}

/**
 * 사진을 버킷 사이로 옮깁니다.
 *
 * 복사가 아니라 이동입니다. 복사하면 승인된 사진이 대기 버킷에도 남는데,
 * 그 버킷은 오래된 것을 지우는 자리라 언젠가 원본만 사라진 상태가 됩니다.
 *
 * 경로는 그대로 둡니다. 후기 행에 담긴 값이 곧 경로라, 버킷만 바뀌면
 * 화면이 어느 쪽을 보든 같은 이름으로 찾습니다.
 */
export async function movePhotoBetweenBuckets(
  config: SupabaseConfig,
  from: string,
  to: string,
  path: string,
): Promise<{ ok: true } | { ok: false; detail: string }> {
  try {
    const response = await fetch(`${config.url}/storage/v1/object/move`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        apikey: config.secretKey,
        authorization: `Bearer ${config.secretKey}`,
      },
      body: JSON.stringify({
        bucketId: from,
        sourceKey: path,
        destinationBucket: to,
        destinationKey: path,
      }),
    });

    if (response.ok) return { ok: true };

    return { ok: false, detail: await readError(response) };
  } catch (error) {
    return { ok: false, detail: `요청 실패: ${describe(error)}` };
  }
}

/**
 * 대기 중인 사진을 관리자가 볼 수 있는 짧은 수명의 주소를 만듭니다.
 *
 * 비공개 버킷이라 공개 주소가 없습니다. 공개 키로 읽을 수 있게 규칙을 열면
 * 승인 전 사진이 그 키를 가진 누구에게나 보이는데, 그 키는 브라우저에 그대로
 * 들어 있습니다. 그래서 서버가 비밀 키로 만들어 건넵니다.
 */
export async function signPhotoView(
  config: SupabaseConfig,
  bucket: string,
  path: string,
  expiresIn = 600,
): Promise<{ ok: true; url: string } | { ok: false; detail: string }> {
  try {
    const response = await fetch(`${config.url}/storage/v1/object/sign/${bucket}/${path}`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        apikey: config.secretKey,
        authorization: `Bearer ${config.secretKey}`,
      },
      body: JSON.stringify({ expiresIn }),
    });

    if (!response.ok) return { ok: false, detail: await readError(response) };

    const payload: unknown = await response.json();
    const signed =
      typeof payload === 'object' && payload !== null
        ? (payload as { signedURL?: unknown }).signedURL
        : null;

    if (typeof signed !== 'string' || signed.length === 0) {
      return { ok: false, detail: `서명 주소를 받지 못했습니다: ${JSON.stringify(payload)}` };
    }

    return { ok: true, url: `${config.url}/storage/v1${signed.startsWith('/') ? '' : '/'}${signed}` };
  } catch (error) {
    return { ok: false, detail: `요청 실패: ${describe(error)}` };
  }
}

/**
 * 장소를 조회합니다.
 *
 * 비밀 키를 쓰므로 접근 규칙을 건너뜁니다. 즉 미승인 제출도 보입니다.
 * 이 함수를 부르기 전에 반드시 관리자인지 확인하세요. 지도가 쓰는 공개
 * 조회는 이 경로가 아니라 브라우저가 공개 키로 직접 가져갑니다.
 */
export async function selectPlaces(config: SupabaseConfig, query: string): Promise<SelectResult> {
  try {
    const response = await fetch(`${config.url}/rest/v1/places?${query}`, {
      headers: {
        apikey: config.secretKey,
        authorization: `Bearer ${config.secretKey}`,
      },
    });

    if (!response.ok) return { ok: false, detail: await readError(response) };

    return { ok: true, rows: await response.json() };
  } catch (error) {
    return { ok: false, detail: `요청 실패: ${describe(error)}` };
  }
}

/**
 * 지금 상태가 기대한 것과 같을 때만 바꿉니다.
 *
 * 조건 없이 바꾸면 낡은 화면이 지나간 판정을 되살립니다. 관리자가 승인한 뒤
 * 뒤로가기로 캐시된 목록이 뜨고, 거기 아직 대기 중으로 보이는 그 카드를
 * 거절하면, 이미 지도에 올라간 장소가 조용히 내려갑니다. from을 함께 보내면
 * 그 갱신은 아무 행에도 닿지 않습니다.
 *
 * 관리자가 한 명이라 잠금은 과하지만, 화면이 낡는 문제는 한 명이어도 그대로
 * 생깁니다. 조건 하나로 공짜로 막습니다.
 *
 * 바뀐 행을 돌려받아 세는 이유는 그것 말고 몇 개가 바뀌었는지 알 방법이
 * 없어서입니다. 0이면 조건에 맞는 행이 없었다는 뜻이고, 그건 실패가 아니라
 * "네가 본 상태가 아니다"라는 답입니다.
 */
export async function updatePlace(
  config: SupabaseConfig,
  id: string,
  from: string,
  patch: Record<string, unknown>,
): Promise<UpdateResult> {
  const query = `id=eq.${encodeURIComponent(id)}&status=eq.${encodeURIComponent(from)}`;

  try {
    const response = await fetch(`${config.url}/rest/v1/places?${query}`, {
      method: 'PATCH',
      headers: {
        'content-type': 'application/json',
        apikey: config.secretKey,
        authorization: `Bearer ${config.secretKey}`,
        prefer: 'return=representation',
      },
      body: JSON.stringify(patch),
    });

    if (!response.ok) return { ok: false, detail: await readError(response) };

    const rows: unknown = await response.json();
    return { ok: true, changed: Array.isArray(rows) ? rows.length : 0 };
  } catch (error) {
    return { ok: false, detail: `요청 실패: ${describe(error)}` };
  }
}

/**
 * 거절 사유를 읽습니다. 서버 로그용입니다.
 *
 * 이 문장을 사용자에게 그대로 보여주지 마세요. 컬럼 이름이나 제약 조건 이름이
 * 들어 있어서 데이터베이스 구조를 알려주게 됩니다. 익명 제출을 받는 서비스라
 * 이 문장을 보는 사람이 곧 공격자일 수 있습니다.
 *
 * 키 값은 여기에 담기지 않습니다.
 */
async function readError(response: Response): Promise<string> {
  try {
    const body: unknown = await response.json();
    const message = (body as { message?: unknown })?.message;
    if (typeof message === 'string' && message.length > 0) {
      return `${response.status}: ${message}`;
    }
  } catch {
    // 본문이 JSON이 아닙니다. 상태 코드만이라도 남깁니다.
  }
  return `HTTP ${response.status}`;
}

function describe(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/**
 * 그림 하나를 공개 버킷에 바로 넣습니다.
 *
 * 후기 사진과 다른 길입니다. 후기는 브라우저가 서명 주소를 받아 직접
 * 올리지만, 링크 썸네일은 서버가 남의 페이지에서 받아온 것이라 이미 서버
 * 손안에 있습니다. 굳이 서명 주소를 만들어 우리가 우리에게 올릴 이유가
 * 없습니다.
 *
 * 승인 시점에만 부릅니다. 대기 버킷을 거치지 않는 것도 그래서입니다 --
 * 관리자가 이미 그 링크를 보고 올리기로 정한 뒤입니다.
 */
export async function uploadPublicImage(
  config: SupabaseConfig,
  path: string,
  bytes: ArrayBuffer,
  contentType: string,
): Promise<{ ok: true } | { ok: false; detail: string }> {
  return putObject(config, 'place-photos', path, bytes, contentType);
}

/**
 * 버킷 하나에 파일 하나를 씁니다. 같은 경로가 있으면 덮어씁니다.
 *
 * 덮어쓰기가 기본인 이유가 부르는 두 곳에서 각각 있습니다. 썸네일은 승인을
 * 두 번 눌러도 버킷에 쓰레기가 안 쌓여야 하고, 스냅샷은 **덮어쓰는 것이
 * 곧 설계입니다** -- 요일 이름 일곱 개가 돌아가며 덮이므로 지우는 코드가
 * 필요 없습니다.
 */
export async function putObject(
  config: SupabaseConfig,
  bucket: string,
  path: string,
  body: ArrayBuffer | string,
  contentType: string,
): Promise<{ ok: true } | { ok: false; detail: string }> {
  try {
    const response = await fetch(`${config.url}/storage/v1/object/${bucket}/${path}`, {
      method: 'POST',
      headers: {
        apikey: config.secretKey,
        authorization: `Bearer ${config.secretKey}`,
        'content-type': contentType,
        'x-upsert': 'true',
      },
      body,
    });

    if (!response.ok) return { ok: false, detail: await readError(response) };
    return { ok: true };
  } catch (error) {
    return { ok: false, detail: `요청 실패: ${describe(error)}` };
  }
}
