import { CURRENT_PLACE_SCHEMA_VERSION, type Place } from '../shared/place';

/**
 * 화면을 만드는 동안 쓰는 임시 데이터입니다.
 *
 * 좌표는 실제 위치지만 추천 이유와 속성 값은 **자리 표시용**이라
 * 실제 방문 경험을 반영하지 않습니다. DB를 붙이기 전에
 * 직접 다녀본 곳의 정보로 교체해야 합니다.
 */

type PlaceSeed = Pick<Place, 'id' | 'name' | 'address' | 'location' | 'categorySlug' | 'summary'> &
  Partial<Place>;

const demo = (seed: PlaceSeed): Place => ({
  schemaVersion: CURRENT_PLACE_SCHEMA_VERSION,
  attributes: {},
  tags: [],
  photos: [],
  status: 'approved',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  ...seed,
});

export const MOCK_PLACES: Place[] = [
  demo({
    id: 'dishoom-covent-garden',
    name: 'Dishoom Covent Garden',
    address: '12 Upper St Martin’s Lane, London WC2H 9FB',
    location: { lat: 51.5113, lng: -0.1273 },
    categorySlug: 'restaurant',
    summary: '(예시) 아이와 함께 가기 좋은 인도 식당입니다.',
    attributes: { strollerIndoor: 'folded', changingTable: true, highChair: true, kidsMenu: true },
    tags: ['브런치'],
  }),
  demo({
    id: 'gails-hampstead',
    name: "Gail's Bakery Hampstead",
    address: '64 Hampstead High Street, London NW3 1QH',
    location: { lat: 51.5561, lng: -0.1781 },
    categorySlug: 'cafe',
    summary: '(예시) 유모차를 세워둘 자리가 있는 동네 베이커리 카페입니다.',
    attributes: { strollerIndoor: 'welcome', changingTable: false, noiseTolerance: 'relaxed' },
  }),
  demo({
    id: 'young-va',
    name: 'Young V&A',
    address: 'Cambridge Heath Road, London E2 9PA',
    location: { lat: 51.5296, lng: -0.0553 },
    categorySlug: 'museum',
    summary: '(예시) 아이가 직접 만지고 놀 수 있는 전시가 많습니다.',
    attributes: {
      liftAccess: 'lift',
      changingTable: true,
      ageBands: ['baby', 'toddler', 'preschool'],
      freeAdmission: true,
      durationMinutes: 120,
      nursingRoom: true,
    },
  }),
  demo({
    id: 'horniman-museum',
    name: 'Horniman Museum and Gardens',
    address: '100 London Road, Forest Hill, London SE23 3PQ',
    location: { lat: 51.441, lng: -0.0611 },
    categorySlug: 'museum',
    summary: '(예시) 정원이 넓어 아이가 뛰어놀기 좋습니다.',
    attributes: { liftAccess: 'lift', changingTable: true, freeAdmission: true, durationMinutes: 180 },
    tags: ['야외'],
  }),
  demo({
    id: 'barbican-centre',
    name: 'Barbican Centre',
    address: 'Silk Street, London EC2Y 8DS',
    location: { lat: 51.52, lng: -0.0937 },
    categorySlug: 'class',
    summary: '(예시) 영유아 대상 음악·미술 워크숍이 정기적으로 열립니다.',
    attributes: {
      liftAccess: 'lift',
      ageBands: ['toddler', 'preschool'],
      bookingRequired: true,
      durationMinutes: 60,
    },
  }),
];
