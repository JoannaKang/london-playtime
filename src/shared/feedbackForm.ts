/**
 * 서비스 자체에 대한 의견을 받는 구글 폼 주소.
 *
 * 앱 안에 폼을 만들지 않습니다. 받고 싶은 것이 「이런 분류도 있으면
 * 좋겠어요」처럼 정형화되지 않은 이야기라, 우리가 칸을 미리 정해두면
 * 정작 듣고 싶은 말이 그 칸에 안 맞아 안 오게 됩니다.
 *
 * 장소가 틀렸다는 이야기는 여기가 아니라 정정 제안이 받습니다. 그쪽은
 * 승인하면 지도가 실제로 바뀌지만 이건 글로만 남습니다 -- 둘이 섞이면
 * 고쳐져야 할 것이 폼에 쌓이고 지도는 그대로입니다. 그래서 화면에서
 * 이 링크를 놓는 자리도 「그 장소」의 문맥 밖이어야 합니다.
 *
 * 비어 있으면 링크를 아예 그리지 않습니다. 눌러도 아무 데도 안 가는
 * 링크는 없는 것보다 나쁩니다.
 */
export function feedbackFormUrl(env: ImportMetaEnv): string | null {
  const raw = env.VITE_FEEDBACK_FORM_URL;
  if (typeof raw !== 'string') return null;

  const url = raw.trim();
  // https만 받습니다. 설정을 잘못 넣어 javascript: 같은 것이 들어오면
  // 링크 하나가 곧 실행 경로가 됩니다.
  return url.startsWith('https://') ? url : null;
}
