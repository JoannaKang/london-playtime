/**
 * GET /api/diagnose — 서버 함수가 왜 안 되는지 스스로 말합니다.
 *
 * 임시 도구입니다. 원인을 찾으면 지웁니다.
 *
 * 값은 절대 담지 않습니다. 환경변수는 있는지 없는지, 키는 어떤 종류로
 * 보이는지만 답합니다. 폰에서 콘솔을 볼 수 없어 화면으로 받아야 하는데,
 * 그 화면은 누구나 열 수 있습니다.
 *
 * 쓰기를 두드릴 때는 이름이 빈 행을 보냅니다. 테이블의 CHECK 제약에 반드시
 * 걸리므로 절대 저장되지 않습니다. 여러 번 열어도 남는 행이 없습니다.
 */

interface ApiResponse {
  status(code: number): ApiResponse;
  json(payload: unknown): void;
}

/** 저장될 수 없는 행. 이름이 비어 CHECK 제약에 걸립니다. */
const DOOMED_ROW = {
  name: '',
  address: '진단',
  lat: 0,
  lng: 0,
  category_slug: '진단',
  summary: '',
  attributes: {},
};

export default async function handler(_request: unknown, response: ApiResponse) {
  const url = process.env.VITE_SUPABASE_URL?.replace(/\/+$/, '');
  const key = process.env.SUPABASE_SECRET_KEY;

  if (!url || !key) {
    return response.status(200).json({
      node: process.version,
      hasSupabaseUrl: Boolean(url),
      secretKeyKind: keyKind(key),
      note: '환경변수가 없어 더 볼 수 없습니다.',
    });
  }

  const table = `${url}/rest/v1/places`;

  /*
   * 헤더 조합을 바꿔가며 어느 쪽이 통하는지 봅니다.
   *
   * "permission denied for table"은 접근 규칙(RLS)이 아니라 그 아래 단계인
   * 테이블 권한에서 막혔다는 뜻입니다. 즉 우리가 보낸 키가 우리가 생각한
   * 역할로 해석되지 않고 있습니다. 어느 헤더가 그 해석을 정하는지 재봅니다.
   */
  response.status(200).json({
    node: process.version,
    secretKeyKind: keyKind(key),
    읽기_둘다: await probe(`${table}?select=id&limit=1`, {}, both(key)),
    쓰기_둘다: await probe(table, post(), both(key)),
    쓰기_apikey만: await probe(table, post(), { apikey: key }),
    쓰기_bearer만: await probe(table, post(), { authorization: `Bearer ${key}` }),
  });
}

function both(key: string): Record<string, string> {
  return { apikey: key, authorization: `Bearer ${key}` };
}

function post(): RequestInit {
  return { method: 'POST', body: JSON.stringify(DOOMED_ROW) };
}

/** 두드려 보고 상태와 사유를 짧게 돌려줍니다. 키는 담기지 않습니다. */
async function probe(
  target: string,
  init: RequestInit,
  auth: Record<string, string>,
): Promise<string> {
  try {
    const response = await fetch(target, {
      ...init,
      headers: { 'content-type': 'application/json', prefer: 'return=minimal', ...auth },
    });

    if (response.ok) return `통과 (${response.status})`;
    // 본문에는 키가 들어가지 않습니다. 길면 폰에서 읽을 수 없으니 자릅니다.
    return `${response.status}: ${(await response.text()).slice(0, 200)}`;
  } catch (error) {
    return `실패: ${error instanceof Error ? error.message : String(error)}`;
  }
}

/**
 * 키가 어떤 종류로 보이는지. 접두사만 봅니다.
 *
 * 공개 키를 비밀 키 자리에 넣으면 접근 규칙이 그대로 적용되고, places에는
 * 쓰기 정책이 하나도 없어서 저장이 통째로 막힙니다.
 */
function keyKind(key: string | undefined): string {
  if (!key) return '없음';
  if (key.startsWith('sb_secret_')) return 'secret (맞습니다)';
  if (key.startsWith('sb_publishable_')) return 'publishable (자리를 바꿔 넣으셨습니다)';
  if (key.startsWith('eyJ')) return '예전 방식 JWT';
  return '알 수 없는 모양';
}
