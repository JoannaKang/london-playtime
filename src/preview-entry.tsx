import { createRoot } from 'react-dom/client';
import { ReviewCard } from './admin/ReviewCard';
import { CURRENT_PLACE_SCHEMA_VERSION, type Place } from './shared/place';
import { INITIAL_ATTRIBUTES, INITIAL_CATEGORIES } from './shared/taxonomy';
import './index.css';

/**
 * 아직 앱에 붙지 않은 조각을 눈으로 보기 위한 페이지입니다. npm run shot:preview.
 *
 * 여기서만 INITIAL_ATTRIBUTES를 직접 읽습니다. 화면 코드는 정의를 useTaxonomy로
 * 받아야 하지만, 이 페이지는 화면이 아니라 조각을 세워두는 받침대입니다.
 * 그리기만 하고 판단은 하지 않으므로 정의가 어디서 왔는지가 중요하지 않습니다.
 *
 * 지금 세워둔 것: 관리자 승인 카드(ReviewCard).
 *
 * 상태는 쿼리로 바꿉니다 — ?state=mismatch. 해시를 쓰면 주소만 바뀌고 문서를
 * 다시 읽지 않아서, 스크린샷 도구가 두 상태를 찍어도 같은 그림이 나옵니다.
 */

/** 실제로 들어올 법한 제출입니다. 좋은 추천 이유와 속성 두 개. */
const submission: Place = {
  id: 'dishoom',
  schemaVersion: CURRENT_PLACE_SCHEMA_VERSION,
  name: 'Dishoom Covent Garden',
  address: '12 Upper St Martins Lane, London WC2H 9FB',
  location: { lat: 51.5128, lng: -0.1274 },
  categorySlug: 'restaurant',
  summary:
    '유모차 끌고 들어가도 아무도 눈치 안 주고, 하이체어도 넉넉해요. 아침 메뉴가 특히 좋은데 11시 전에 가면 줄이 짧습니다. 화장실에 기저귀 갈이대가 있어요.',
  attributes: { highChair: true, changingTable: true, durationMinutes: 90 },
  tags: [],
  photos: [],
  status: 'pending',
  createdAt: '2026-08-03T10:00:00.000Z',
  updatedAt: '2026-08-03T10:00:00.000Z',
};

const restaurant = INITIAL_CATEGORIES.find((category) => category.slug === 'restaurant');

/** 핀이 다른 동네에 찍힌 제출. 이 카드가 잡아야 하는 바로 그 경우입니다. */
const MISMATCHED = '25 Downham Road, London N1 5AA, UK';
const MATCHED = '12 Upper St Martins Ln, London WC2H 9FB, UK';

function Preview() {
  const mismatch = new URLSearchParams(window.location.search).get('state') === 'mismatch';

  return (
    <div style={{ height: '100vh' }}>
      <ReviewCard
        place={submission}
        category={restaurant}
        attributes={INITIAL_ATTRIBUTES}
        geocodedAddress={mismatch ? MISMATCHED : MATCHED}
        now={new Date('2026-08-03T12:00:00.000Z')}
        onApprove={() => undefined}
        onReject={() => undefined}
        onSkip={() => undefined}
      />
    </div>
  );
}

const root = document.getElementById('root');
if (!root) throw new Error('#root를 찾지 못했습니다.');
createRoot(root).render(<Preview />);
