/**
 * GET /api/diagnose — 서버 함수가 왜 안 되는지 스스로 말합니다.
 *
 * 임시 도구입니다. 원인을 찾으면 지웁니다.
 *
 * 값은 절대 담지 않습니다. 환경변수는 있는지 없는지, 키는 어떤 종류로
 * 보이는지만 답합니다. 폰에서 콘솔을 볼 수 없어 화면으로 받아야 하는데,
 * 그 화면은 누구나 열 수 있습니다.
 */

interface ApiResponse {
  status(code: number): ApiResponse;
  json(payload: unknown): void;
}

export default async function handler(_request: unknown, response: ApiResponse) {
  response.status(200).json({
    node: process.version,
    hasSupabaseUrl: Boolean(process.env.VITE_SUPABASE_URL),
    // 값이 아니라 종류만 봅니다. 가장 흔한 실수가 키를 바꿔 넣는 것입니다.
    secretKeyKind: keyKind(process.env.SUPABASE_SECRET_KEY),
    write: await probeWrite(),
  });
}

/**
 * 키가 어떤 종류로 보이는지.
 *
 * 공개 키를 비밀 키 자리에 넣으면 접근 규칙이 그대로 적용되고, places에는
 * 쓰기 정책이 하나도 없어서 저장이 통째로 막힙니다. 증상이 지금과 같습니다.
 * 접두사만으로 구분되므로 값을 볼 필요가 없습니다.
 */
function keyKind(key: string | undefined): string {
  if (!key) return '없음';
  if (key.startsWith('sb_secret_')) return 'secret (맞습니다)';
  if (key.startsWith('sb_publishable_')) return 'publishable (자리를 바꿔 넣으셨습니다)';
  if (key.startsWith('eyJ')) return '예전 방식 JWT';
  return '알 수 없는 모양';
}

/**
 * 쓰기 경로를 실제로 두드려 봅니다. 다만 절대 저장되지 않습니다.
 *
 * 이름이 빈 행을 보냅니다. 테이블의 CHECK 제약에 반드시 걸리므로 성공할 수
 * 없습니다. 그런데 돌아오는 거절 사유가 어느 단계에서 막혔는지 알려줍니다.
 *
 *   "row-level security" 가 보이면 → 접근 규칙에서 막힌 것. 키 문제입니다.
 *   "check constraint"  가 보이면 → 규칙은 통과. 쓰기 경로 자체는 열려 있습니다.
 *
 * 어느 쪽이든 행은 만들어지지 않으므로, 이 주소를 여러 번 열어도 남는 것이
 * 없습니다.
 */
async function probeWrite(): Promise<string> {
  try {
    const { insertPlace, readSupabaseConfig } = await import('./_supabase.js');

    const config = readSupabaseConfig(process.env);
    if (!config) return '환경변수가 없어 시도하지 못했습니다.';

    const result = await insertPlace(config, {
      name: '', // CHECK 제약에 걸립니다. 이 행은 만들어질 수 없습니다.
      address: '진단',
      lat: 0,
      lng: 0,
      category_slug: '진단',
      summary: '',
      attributes: {},
    });

    return result.ok ? '뜻밖에 성공했습니다. 들어간 행을 지워주세요.' : result.detail;
  } catch (error) {
    return `실패: ${error instanceof Error ? error.message : String(error)}`;
  }
}
