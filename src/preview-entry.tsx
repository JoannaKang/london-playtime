import { createRoot } from 'react-dom/client';
import { EditReviewCard } from './admin/EditReviewCard';
import { ReviewCard } from './admin/ReviewCard';
import { CURRENT_PLACE_SCHEMA_VERSION, type Place } from './shared/place';
import type { QueuedEdit } from './shared/placeEditRow';
import { INITIAL_ATTRIBUTES, INITIAL_CATEGORIES } from './shared/taxonomy';
import './index.css';

/**
 * 아직 앱에 붙지 않은 조각을 눈으로 보기 위한 페이지입니다. npm run shot:preview.
 *
 * 여기서만 INITIAL_ATTRIBUTES를 직접 읽습니다. 화면 코드는 정의를 useTaxonomy로
 * 받아야 하지만, 이 페이지는 화면이 아니라 조각을 세워두는 받침대입니다.
 * 그리기만 하고 판단은 하지 않으므로 정의가 어디서 왔는지가 중요하지 않습니다.
 *
 * 지금 세워둔 것: 관리자 승인 카드(ReviewCard)와 정정 판정 카드(EditReviewCard).
 *
 * 상태는 쿼리로 바꿉니다 — ?state=mismatch. 해시를 쓰면 주소만 바뀌고 문서를
 * 다시 읽지 않아서, 스크린샷 도구가 두 상태를 찍어도 같은 그림이 나옵니다.
 */

/**
 * 광고 제출. 이 카드가 존재하는 이유가 이걸 잡는 것입니다.
 *
 * 공백 없는 긴 URL은 레이아웃을 깨는 입력이기도 합니다. 본문이
 * overflow-y: auto라 가로축이 auto로 계산되고, 안 끊기면 카드가 통째로
 * 가로 스크롤 컨테이너가 되어 주소 두 줄이 화면 밖으로 밀려납니다.
 * 테스트로는 볼 수 없어서 그림으로 지킵니다.
 */
const SPAM_SUMMARY =
  '저희 가게 놀러오세요 예약은 https://example-restaurant-booking-platform.co.uk/reserve?ref=promo&campaign=spring2026&utm_source=parents 에서 하시면 됩니다';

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

/*
 * 핀을 옮기자는 정정 제안.
 *
 * 이 카드는 지금까지 어느 그림에도 없었습니다. 분류 변경 줄도 마찬가지라,
 * 줄이 여럿 쌓였을 때 카드가 어떤 모양이 되는지 아무도 눈으로 본 적이
 * 없습니다. 세 종류를 한 카드에 담아 그 겹침을 봅니다.
 *
 * 좌표는 Scenery Cafe에서 남쪽으로 약 170m입니다 -- 실제로 들어올 법한
 * 정정의 크기입니다. 3km짜리는 장난이고, 5m짜리는 굳이 고칠 일이 아닙니다.
 */
const pinEdit: QueuedEdit = {
  id: 'edit-1',
  placeId: 'scenery',
  place: {
    name: 'Scenery Cafe',
    categorySlug: 'cafe',
    attributes: { highChair: false, strollerIndoor: 'folded' },
    location: { lat: 51.50366, lng: -0.0993 },
  },
  changes: { highChair: { from: false, to: true } },
  newCategorySlug: 'restaurant',
  location: { lat: 51.50213, lng: -0.0993 },
  closed: false,
  confirmed: false,
  status: 'pending',
  createdAt: '2026-08-07T09:00:00.000Z',
};

/** 핀이 다른 동네에 찍힌 제출. 이 카드가 잡아야 하는 바로 그 경우입니다. */
const MISMATCHED = '25 Downham Road, London N1 5AA, UK';
const MATCHED = '12 Upper St Martins Ln, London WC2H 9FB, UK';

function Preview() {
  const state = new URLSearchParams(window.location.search).get('state');
  const mismatch = state === 'mismatch';
  const place =
    state === 'spam'
      ? { ...submission, summary: SPAM_SUMMARY, attributes: {} }
      : submission;

  if (state === 'edit-pin') {
    return (
      <div style={{ height: '100dvh' }}>
        <EditReviewCard
          edit={pinEdit}
          categories={INITIAL_CATEGORIES}
          attributes={INITIAL_ATTRIBUTES}
          onApprove={() => undefined}
          onReject={() => undefined}
          onSkip={() => undefined}
        />
      </div>
    );
  }

  return (
    // 앱의 #root와 같은 100dvh입니다. 100vh를 쓰면 iOS에서 주소창이 펴져
    // 있을 때 고정 푸터가 화면 아래로 밀립니다.
    <div style={{ height: '100dvh' }}>
      <ReviewCard
        place={place}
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
