/**
 * 브라우저가 Supabase로 직접 갈 때 필요한 설정.
 *
 * 지도와 관리자 화면이 같은 값을 씁니다. 원래 관리자 쪽에만 있었는데,
 * 지도가 승인된 장소를 직접 읽게 되면서 두 곳이 됐습니다. 환경변수 이름을
 * 두 군데 적어두면 한쪽만 고치는 날이 옵니다.
 *
 * 여기 오는 키는 공개 키뿐입니다. 브라우저에 노출되라고 만든 값이고,
 * 무엇을 할 수 있는지는 키가 아니라 데이터베이스 접근 규칙이 정합니다.
 * 비밀 키는 이 파일 근처에 올 일이 없습니다 — 서버 함수 안에만 있습니다.
 */

export interface SupabaseConfig {
  url: string;
  /** 공개 키입니다. 브라우저에 노출되라고 만든 값입니다. */
  publishableKey: string;
}

/** 실제로 읽는 두 값만 요구합니다. import.meta.env 전체를 받으면 테스트에서 가짜를 만들 수 없습니다. */
export interface SupabaseEnv {
  VITE_SUPABASE_URL?: string;
  VITE_SUPABASE_PUBLISHABLE_KEY?: string;
}

export function readSupabaseConfig(env: SupabaseEnv): SupabaseConfig | null {
  const url = env.VITE_SUPABASE_URL;
  const publishableKey = env.VITE_SUPABASE_PUBLISHABLE_KEY;
  // 하나만 있으면 없는 것으로 봅니다. 반쯤 있는 설정으로 요청을 보내면
  // 401이 돌아오고, 그건 "설정이 빠졌다"보다 알아내기 어렵습니다.
  if (!url || !publishableKey) return null;

  // 끝의 빗금을 떼어냅니다. 붙은 채로 경로를 이으면 //auth/v1/... 이 됩니다.
  return { url: url.replace(/\/+$/, ''), publishableKey };
}
