declare global {
  interface Window {
    gm_authFailure?: () => void;
  }
}

type Listener = () => void;

const listeners = new Set<Listener>();
let installed = false;

/**
 * 키 인증 실패를 감지합니다.
 *
 * 구글은 이 실패를 스크립트 로드 오류로 알려주지 않습니다. 스크립트 자체는
 * 정상적으로 받아지고, 지도를 만드는 시점에 전역 콜백 gm_authFailure를 부릅니다.
 * 그래서 로더의 onerror로는 잡히지 않고, 우리 안내 대신 구글이 그린
 * 회색 "Oops!" 화면이 그대로 노출됩니다.
 *
 * 리퍼러 제한에 안 걸린 주소로 접속했거나, 결제 계정이 없거나,
 * API를 사용 설정하지 않은 경우가 모두 여기로 들어옵니다.
 */
export function onGoogleMapsAuthFailure(listener: Listener): () => void {
  listeners.add(listener);
  install();

  return () => {
    listeners.delete(listener);
  };
}

function install(): void {
  if (installed) return;
  installed = true;

  window.gm_authFailure = () => {
    // 순회 중 구독이 해제돼도 안전하도록 복사본을 씁니다.
    for (const notify of [...listeners]) {
      notify();
    }
  };
}
