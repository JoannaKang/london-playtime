/**
 * 관리자인지 확인합니다.
 *
 * 로그인 화면은 가리개일 뿐 보안이 아닙니다. 실제 방어선은 여기입니다.
 * 화면을 거치지 않고 /api/admin/*를 직접 부르는 길이 언제나 열려 있습니다.
 *
 * 접근 규칙(RLS)에 관리자 예외를 만들지 않습니다. 그러면 관리자 이메일이
 * SQL에 박혀 배포 대상이 되고, 읽기는 브라우저 직통·쓰기는 서버 함수로
 * 경로가 갈리며, 규칙을 잘못 쓰면 미승인 제출이 그대로 공개됩니다.
 * 관리자는 읽기도 쓰기도 전부 서버 함수 한 경로로 지나갑니다.
 *
 * 확인은 두 단계입니다.
 *   1. 토큰이 진짜인가 — Supabase에게 물어봅니다. 우리가 판단하지 않습니다.
 *   2. 그 사람이 관리자인가 — 이메일을 ADMIN_EMAIL과 맞춰봅니다.
 *
 * 토큰만 보고 통과시키면 누구나 가입해서 관리자가 됩니다.
 */

export type AdminCheck =
  | { ok: true; email: string }
  | { ok: false; status: number; message: string };

export interface AdminConfig {
  url: string;
  /** 공개 키입니다. 토큰을 확인해달라고 부탁할 때만 씁니다. */
  publishableKey: string;
  adminEmail: string;
}

export function readAdminConfig(env: NodeJS.ProcessEnv): AdminConfig | null {
  const url = env.VITE_SUPABASE_URL;
  const publishableKey = env.VITE_SUPABASE_PUBLISHABLE_KEY;
  const adminEmail = env.ADMIN_EMAIL;
  if (!url || !publishableKey || !adminEmail) return null;

  return { url: url.replace(/\/+$/, ''), publishableKey, adminEmail: adminEmail.trim() };
}

/**
 * Authorization 헤더의 토큰으로 관리자인지 확인합니다.
 *
 * 실패 사유를 자세히 알려주지 않습니다. "토큰이 만료됨"과 "관리자가 아님"을
 * 구분해 주면, 어느 이메일이 관리자인지 하나씩 넣어보며 찾아낼 수 있습니다.
 */
export async function checkAdmin(
  config: AdminConfig,
  authorization: string | undefined,
): Promise<AdminCheck> {
  const token = readBearer(authorization);
  if (!token) return denied(401);

  let email: string | null;
  try {
    email = await fetchEmail(config, token);
  } catch {
    // 우리 잘못이라 그렇게 답합니다. 로그인 화면으로 돌려보내면 안 됩니다.
    return { ok: false, status: 503, message: '지금은 확인할 수 없어요. 잠시 뒤 다시 열어주세요.' };
  }

  if (!email) return denied(401);
  // 대소문자만 다른 이메일은 같은 사람입니다.
  if (email.toLowerCase() !== config.adminEmail.toLowerCase()) return denied(403);

  return { ok: true, email };
}

function denied(status: number): AdminCheck {
  return { ok: false, status, message: '권한이 없어요.' };
}

function readBearer(authorization: string | undefined): string | null {
  if (!authorization) return null;

  const [scheme, token] = authorization.split(' ');
  if (scheme?.toLowerCase() !== 'bearer' || !token) return null;

  return token;
}

/**
 * 토큰이 진짜인지 Supabase에게 물어봅니다.
 *
 * 서명을 직접 검증하지 않습니다. 그러려면 비밀을 하나 더 들고 있어야 하고,
 * 무엇보다 만료·차단·삭제된 계정을 우리가 알 방법이 없습니다. 토큰이
 * 문법적으로 멀쩡한 것과 지금 유효한 것은 다릅니다.
 */
async function fetchEmail(config: AdminConfig, token: string): Promise<string | null> {
  const response = await fetch(`${config.url}/auth/v1/user`, {
    headers: { apikey: config.publishableKey, authorization: `Bearer ${token}` },
  });

  if (!response.ok) return null;

  const body: unknown = await response.json();
  const email = (body as { email?: unknown })?.email;
  return typeof email === 'string' && email.length > 0 ? email : null;
}
