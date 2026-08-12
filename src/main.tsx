import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Analytics } from '@vercel/analytics/react';
import { Root } from './Root';
import './index.css';

/*
 * 방문 집계.
 *
 * 화면에는 아무것도 안 그립니다. `/_vercel/insights/script.js`를 불러오는
 * script 태그 하나를 붙일 뿐입니다.
 *
 * ---- 왜 이것을 골랐나 ----
 *
 * 쿠키를 안 쓰기 때문입니다. 구글 애널리틱스를 붙이면 동의창이 필요해지고,
 * 그 배너는 폰에서 지도를 가립니다. /privacy에 「동의창이 안 뜨는 이유입니다」
 * 라고 적어둔 약속을 지키면서 셀 수 있는 길이 이쪽이었습니다.
 *
 * 스크립트를 우리 도메인 경로에서 받아오는 것도 이유입니다. 남의 도메인에서
 * 오는 비콘은 광고 차단기에 잘리고, 그러면 세려고 붙인 것이 안 세집니다.
 *
 * ---- Root 안이 아니라 여기인 이유 ----
 *
 * Root는 화면 테스트가 렌더합니다. 거기 두면 테스트마다 이 스크립트가 딸려
 * 붙고, jsdom이 못 받아오는 주소를 매번 두드립니다.
 *
 * ---- 무엇이 안 보이는지 ----
 *
 * 페이지뷰만 셉니다. 그런데 이 앱은 화면이 바뀌어도 주소가 안 바뀝니다 --
 * 카테고리를 고르는 것도, 속성 필터를 켜는 것도, 시트에서 길찾기를 누르는
 * 것도 전부 `/` 안에서 일어납니다. **그래서 「몇 명이 왔나」는 보이고 「무엇을
 * 했나」는 하나도 안 보입니다.** 후자를 재려면 track()으로 이벤트를 손으로
 * 심어야 하고, 아직 안 심었습니다.
 *
 * ---- 대시보드에서 켜야 돕니다 ----
 *
 * 이 줄만으로는 아무것도 안 쌓입니다. Vercel 프로젝트의 Analytics 탭에서
 * 켜야 스크립트 주소가 살아납니다. VERCEL.md에 적어뒀습니다.
 */

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error('#root 엘리먼트를 찾을 수 없습니다.');
}

createRoot(rootElement).render(
  <StrictMode>
    <Root />
    <Analytics />
  </StrictMode>,
);
