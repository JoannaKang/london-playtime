/**
 * 관리자 로그인.
 *
 * 비밀번호가 없습니다. 이메일로 링크를 받아 누르면 들어옵니다. 관리자가
 * 한 명이고 폰에서 쓰는데, 비밀번호를 만들면 저장·재설정·변경 화면이 딸려
 * 오고 그걸 쓰는 사람은 세상에 한 명입니다.
 *
 * @supabase/supabase-js를 쓰지 않습니다. 그 라이브러리는 60KB가 넘는데,
 * 지도만 보러 온 부모들이 그 무게를 함께 짊어질 이유가 없습니다. 우리가
 * 필요한 것은 요청 세 개(링크 보내기·토큰 갱신·로그아웃)와 주소에서 토큰을
 * 꺼내는 일뿐입니다.
 *
 * 이 화면은 가리개일 뿐 보안이 아닙니다. 실제 방어선은 서버가 토큰을
 * 확인하고 ADMIN_EMAIL과 대조하는 것입니다. 여기를 뚫어도 얻는 것이 없습니다.
 */

export interface AuthConfig {
  url: string;
  /** 공개 키입니다. 브라우저에 노출되라고 만든 값입니다. */
  publishableKey: string;
}

export interface AdminSession {
  accessToken: string;
  refreshToken: string;
  email: string;
}

/**
 * 갱신용 토큰을 브라우저에 남깁니다.
 *
 * 접근 토큰은 한 시간이면 만료되는데, 그때마다 메일을 다시 받게 하면 아무도
 * 쓰지 않습니다. 갱신용 토큰만 남기고 접근 토큰은 메모리에만 둡니다.
 */
const STORAGE_KEY = 'london-playtime.admin-refresh';

/** 실제로 읽는 두 값만 요구합니다. import.meta.env 전체를 받으면 테스트에서 가짜를 만들 수 없습니다. */
export interface AuthEnv {
  VITE_SUPABASE_URL?: string;
  VITE_SUPABASE_PUBLISHABLE_KEY?: string;
}

export function readAuthConfig(env: AuthEnv): AuthConfig | null {
  const url = env.VITE_SUPABASE_URL;
  const publishableKey = env.VITE_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !publishableKey) return null;

  return { url: url.replace(/\/+$/, ''), publishableKey };
}

export type SendResult = { ok: true } | { ok: false; message: string };

/**
 * 로그인 링크를 보냅니다.
 *
 * create_user를 false로 둡니다. 이 링크로 계정이 새로 만들어지면 안 됩니다 —
 * 관리자 계정은 대시보드에서 한 번 만들어 두는 것으로 끝입니다.
 *
 * 성공과 "그런 계정 없음"을 구분해서 알려주지 않습니다. 구분해 주면 이메일을
 * 하나씩 넣어보며 누가 관리자인지 찾아낼 수 있습니다.
 */
export async function sendMagicLink(
  config: AuthConfig,
  email: string,
  redirectTo: string,
): Promise<SendResult> {
  const target = `${config.url}/auth/v1/otp?redirect_to=${encodeURIComponent(redirectTo)}`;

  try {
    const response = await fetch(target, {
      method: 'POST',
      headers: { 'content-type': 'application/json', apikey: config.publishableKey },
      body: JSON.stringify({ email: email.trim(), create_user: false }),
    });

    // 429는 짧은 시간에 너무 여러 번 보낸 경우입니다. 이것만은 구분해서
    // 알려줍니다 — 안 그러면 안 오는 줄 알고 계속 누릅니다.
    if (response.status === 429) {
      return { ok: false, message: '조금 뒤에 다시 눌러주세요. 메일은 곧 도착해요.' };
    }
    if (!response.ok) return { ok: false, message: '보내지 못했어요. 잠시 뒤 다시 눌러주세요.' };

    return { ok: true };
  } catch {
    return { ok: false, message: '연결이 끊겼어요. 잠시 뒤 다시 눌러주세요.' };
  }
}

/**
 * 메일의 링크를 누르고 돌아왔는지 봅니다.
 *
 * Supabase는 토큰을 주소의 # 뒤에 붙여 보냅니다. 그 부분은 서버로 전송되지
 * 않아서 로그에 남지 않습니다. 읽은 뒤에는 주소에서 지웁니다 — 남겨두면
 * 새로고침할 때마다 다시 읽히고, 무엇보다 주소창을 공유하면 그대로 넘어갑니다.
 */
export function readSessionFromUrl(location: Location, history: History): AdminSession | null {
  const hash = location.hash.startsWith('#') ? location.hash.slice(1) : location.hash;
  if (!hash) return null;

  const params = new URLSearchParams(hash);
  const accessToken = params.get('access_token');
  const refreshToken = params.get('refresh_token');
  if (!accessToken || !refreshToken) return null;

  history.replaceState(null, '', `${location.pathname}${location.search}`);
  // 이메일은 아직 모릅니다. 갱신하거나 서버에 물어볼 때 채워집니다.
  return { accessToken, refreshToken, email: '' };
}

/**
 * 메일로 받은 숫자 코드로 들어갑니다.
 *
 * 링크와 같은 요청으로 함께 나갑니다. 다만 링크는 한 번 열면 소모되는데,
 * 메일 앱이나 보안 필터가 미리 열어보는 일이 있어서 사용자가 누를 때는 이미
 * 죽어 있곤 합니다. 숫자는 미리 열어봐도 아무 일이 없습니다.
 *
 * 폰에서 메일과 브라우저를 오가는 것보다 숫자 여섯 자를 옮겨 적는 편이
 * 빠르기도 합니다.
 */
export async function verifyCode(
  config: AuthConfig,
  email: string,
  code: string,
): Promise<AdminSession | null> {
  /*
   * 종류를 두 번 시도합니다.
   *
   * Supabase는 계정이 이미 있으면 'magiclink', 새로 만드는 흐름이면 'email'로
   * 봅니다. 우리는 create_user를 false로 두어 늘 앞쪽이지만, 그 판단이 언제
   * 바뀔지 우리가 정하지 못합니다. 한 번 더 물어보는 값이 배포 한 번보다
   * 쌉니다.
   */
  for (const type of ['email', 'magiclink']) {
    try {
      const response = await fetch(`${config.url}/auth/v1/verify`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', apikey: config.publishableKey },
        body: JSON.stringify({ type, email: email.trim(), token: code.trim() }),
      });

      if (!response.ok) continue;

      const session = remember(await response.json());
      if (session) return session;
    } catch {
      // 연결 문제입니다. 다른 종류로 시도해도 마찬가지라 여기서 멈춥니다.
      return null;
    }
  }

  return null;
}

/**
 * 로그인이 실패한 이유를 주소에서 읽습니다.
 *
 * Supabase는 실패도 # 뒤에 붙여 보냅니다. 이걸 안 읽으면 링크를 눌렀는데
 * 로그인 화면만 다시 뜨고, 왜 안 됐는지 알 방법이 없습니다. 만료된 링크를
 * 다시 누르며 시간을 씁니다.
 *
 * 읽은 뒤 주소에서 지웁니다. 새로고침할 때마다 지난 실패가 다시 뜨면
 * 방금 보낸 링크가 또 실패한 것처럼 보입니다.
 */
export function readAuthError(location: Location, history: History): string | null {
  const hash = location.hash.startsWith('#') ? location.hash.slice(1) : location.hash;
  if (!hash) return null;

  const params = new URLSearchParams(hash);
  const code = params.get('error_code');
  const error = params.get('error');
  if (!code && !error) return null;

  history.replaceState(null, '', `${location.pathname}${location.search}`);

  // 만료가 압도적으로 흔합니다. 링크는 한 번만 쓸 수 있고, 메일 앱이
  // 미리 열어보다 먼저 써버리는 일도 있습니다.
  if (code === 'otp_expired') return '링크가 만료됐어요. 새로 보내서 바로 눌러주세요.';
  if (code === 'access_denied' || error === 'access_denied') {
    return '이 링크로는 들어올 수 없어요. 새로 보내주세요.';
  }
  return '로그인하지 못했어요. 새로 보내주세요.';
}

/** 저장해둔 갱신용 토큰으로 다시 들어갑니다. 없으면 null입니다. */
export async function resumeSession(config: AuthConfig): Promise<AdminSession | null> {
  const stored = readStored();
  return stored ? refreshSession(config, stored) : null;
}

export async function refreshSession(
  config: AuthConfig,
  refreshToken: string,
): Promise<AdminSession | null> {
  try {
    const response = await fetch(`${config.url}/auth/v1/token?grant_type=refresh_token`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', apikey: config.publishableKey },
      body: JSON.stringify({ refresh_token: refreshToken }),
    });

    if (!response.ok) {
      // 만료됐거나 취소된 토큰입니다. 들고 있어봐야 계속 실패합니다.
      forget();
      return null;
    }

    return remember(await response.json());
  } catch {
    // 연결 문제일 수 있으니 저장된 토큰은 지우지 않습니다.
    return null;
  }
}

/** 로그인 직후 받은 토큰을 저장하고 이메일을 채웁니다. */
export function keepSession(session: AdminSession): void {
  write(session.refreshToken);
}

export function signOut(): void {
  forget();
}

function remember(body: unknown): AdminSession | null {
  const raw = body as {
    access_token?: unknown;
    refresh_token?: unknown;
    user?: { email?: unknown };
  };

  if (typeof raw?.access_token !== 'string' || typeof raw?.refresh_token !== 'string') return null;

  write(raw.refresh_token);
  return {
    accessToken: raw.access_token,
    refreshToken: raw.refresh_token,
    email: typeof raw.user?.email === 'string' ? raw.user.email : '',
  };
}

/*
 * 저장소가 없을 수 있습니다. 사파리 비공개 모드가 그렇습니다.
 * 그때는 로그인이 이번 방문에만 유지되고, 그건 못 쓰는 것보다 낫습니다.
 */
function readStored(): string | null {
  try {
    return window.localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

function write(token: string): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, token);
  } catch {
    // 이번 방문에만 유지됩니다.
  }
}

function forget(): void {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // 지울 것이 없습니다.
  }
}
