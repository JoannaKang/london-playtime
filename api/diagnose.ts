/**
 * GET /api/diagnose — 서버 함수가 왜 죽는지 스스로 말합니다.
 *
 * 임시 도구입니다. 원인을 찾으면 지웁니다.
 *
 * 이 파일에는 정적 임포트가 하나도 없습니다. 그래서 불러오는 단계에서 죽을
 * 수 없고, 다른 모듈을 하나씩 동적으로 불러보며 어느 것이 실패하는지
 * 알려줄 수 있습니다. /api/places가 FUNCTION_INVOCATION_FAILED로 죽는데
 * 코드가 실행되기 전이라 어떤 로그도 남지 않는 상황을 풀기 위한 것입니다.
 *
 * 값은 절대 담지 않습니다. 환경변수는 있는지 없는지만 참·거짓으로 답합니다.
 * 폰에서 콘솔을 볼 수 없어 화면으로 받아야 하는데, 그 화면은 누구나 열 수
 * 있습니다.
 */

interface ApiResponse {
  status(code: number): ApiResponse;
  json(payload: unknown): void;
}

export default async function handler(_request: unknown, response: ApiResponse) {
  response.status(200).json({
    node: process.version,
    // 이름만 봅니다. 값은 어디에도 담지 않습니다.
    hasSupabaseUrl: Boolean(process.env.VITE_SUPABASE_URL),
    hasSupabaseSecret: Boolean(process.env.SUPABASE_SECRET_KEY),
    // api/ 바깥의 src/를 빌드가 따라오는지.
    shared: await tryImport(() => import('../src/shared/serviceArea.js')),
    // 같은 폴더 안의 도우미 파일을 따라오는지.
    sibling: await tryImport(() => import('./_supabase.js')),
    // 실제로 /api/places가 쓰는 것. 여기가 실패하면 그게 원인입니다.
    logic: await tryImport(() => import('./_submitPlace.js')),
  });
}

/** 불러보고, 실패하면 이유를 문장으로 돌려줍니다. */
async function tryImport(load: () => Promise<object>): Promise<string> {
  try {
    const module = await load();
    return `ok: ${Object.keys(module).sort().join(', ')}`;
  } catch (error) {
    return `실패: ${describe(error)}`;
  }
}

function describe(error: unknown): string {
  if (!(error instanceof Error)) return String(error);
  // 스택 첫 줄까지만 봅니다. 전부 담으면 폰 화면에서 읽을 수가 없습니다.
  const [first] = (error.stack ?? '').split('\n').slice(1, 2);
  return first ? `${error.message} (${first.trim()})` : error.message;
}
