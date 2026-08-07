/// <reference types="vite/client" />

/**
 * 이 앱이 쓰는 환경변수.
 *
 * 선언해두지 않으면 `import.meta.env.VITE_어쩌고`가 전부 any가 됩니다.
 * 이름을 잘못 적어도 타입 검사가 통과하고, 배포하고 나서야 값이 undefined인
 * 것을 알게 됩니다.
 *
 * 전부 물음표가 붙어 있습니다. 빌드할 때 값이 없으면 실제로 없는 채로
 * 들어오기 때문입니다. 없을 때 무엇을 할지는 읽는 쪽이 정합니다.
 *
 * VITE_가 붙은 값만 여기 있습니다. 이 접두사가 붙으면 빌드 결과물에 그대로
 * 들어가 브라우저에서 누구나 볼 수 있습니다. SUPABASE_SECRET_KEY와
 * ADMIN_EMAIL은 서버 함수에서 process.env로 읽고, 여기 있으면 안 됩니다.
 */
interface ImportMetaEnv {
  /** 지도 키. 노출이 불가피해서 HTTP 리퍼러 제한으로 보호합니다. */
  readonly VITE_GOOGLE_MAPS_API_KEY?: string;
  /** Supabase 프로젝트 주소. 공개됩니다. */
  readonly VITE_SUPABASE_URL?: string;
  /** 공개 키. 원래 브라우저에 노출하라고 만든 값입니다. */
  readonly VITE_SUPABASE_PUBLISHABLE_KEY?: string;
  /** 서비스 의견을 받는 구글 폼 주소. 비우면 링크를 안 그립니다. */
  readonly VITE_FEEDBACK_FORM_URL?: string;
}
