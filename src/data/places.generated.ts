// 이 파일은 `npm run import:places`가 만듭니다. 직접 고치지 마세요.
// 내용을 바꾸려면 data/places.csv를 고치고 다시 가져오세요.

import type { Place } from '../shared/place';

export const IMPORTED_PLACES: Place[] = [
  {
    "id": "dishoom-covent-garden",
    "schemaVersion": 1,
    "name": "Dishoom Covent Garden",
    "address": "12 Upper St Martin's Lane, London WC2H 9FB",
    "location": {
      "lat": 51.5113,
      "lng": -0.1273
    },
    "categorySlug": "restaurant",
    "summary": "(예시) 아이와 함께 가기 좋은 인도 식당입니다.",
    "attributes": {
      "strollerIndoor": "folded",
      "changingTable": true,
      "highChair": true,
      "kidsMenu": true
    },
    "tags": [
      "브런치"
    ],
    "photos": [],
    "status": "approved",
    "createdAt": "2026-08-02T09:29:03.631Z",
    "updatedAt": "2026-08-02T09:29:03.631Z"
  },
  {
    "id": "gails-hampstead",
    "schemaVersion": 1,
    "name": "Gail's Bakery Hampstead",
    "address": "64 Hampstead High Street, London NW3 1QH",
    "location": {
      "lat": 51.5561,
      "lng": -0.1781
    },
    "categorySlug": "cafe",
    "summary": "(예시) 유모차를 세워둘 자리가 있는 동네 베이커리 카페입니다.",
    "attributes": {
      "strollerIndoor": "welcome",
      "changingTable": false,
      "noiseTolerance": "relaxed"
    },
    "tags": [],
    "photos": [],
    "status": "approved",
    "createdAt": "2026-08-02T09:29:03.631Z",
    "updatedAt": "2026-08-02T09:29:03.631Z"
  },
  {
    "id": "young-va",
    "schemaVersion": 1,
    "name": "Young V&A",
    "address": "Cambridge Heath Road, London E2 9PA",
    "location": {
      "lat": 51.5296,
      "lng": -0.0553
    },
    "categorySlug": "museum",
    "summary": "(예시) 아이가 직접 만지고 놀 수 있는 전시가 많습니다.",
    "attributes": {
      "liftAccess": "lift",
      "changingTable": true,
      "ageBands": [
        "baby",
        "toddler",
        "preschool"
      ],
      "durationMinutes": 120,
      "freeAdmission": true,
      "nursingRoom": true
    },
    "tags": [],
    "photos": [],
    "status": "approved",
    "createdAt": "2026-08-02T09:29:03.631Z",
    "updatedAt": "2026-08-02T09:29:03.631Z"
  },
  {
    "id": "horniman-museum",
    "schemaVersion": 1,
    "name": "Horniman Museum and Gardens",
    "address": "100 London Road, Forest Hill, London SE23 3PQ",
    "location": {
      "lat": 51.441,
      "lng": -0.0611
    },
    "categorySlug": "museum",
    "summary": "(예시) 정원이 넓어 아이가 뛰어놀기 좋습니다.",
    "attributes": {
      "liftAccess": "lift",
      "changingTable": true,
      "durationMinutes": 180,
      "freeAdmission": true
    },
    "tags": [
      "야외"
    ],
    "photos": [],
    "status": "approved",
    "createdAt": "2026-08-02T09:29:03.631Z",
    "updatedAt": "2026-08-02T09:29:03.631Z"
  },
  {
    "id": "barbican-centre",
    "schemaVersion": 1,
    "name": "Barbican Centre",
    "address": "Silk Street, London EC2Y 8DS",
    "location": {
      "lat": 51.52,
      "lng": -0.0937
    },
    "categorySlug": "class",
    "summary": "(예시) 영유아 대상 음악·미술 워크숍이 정기적으로 열립니다.",
    "attributes": {
      "liftAccess": "lift",
      "ageBands": [
        "toddler",
        "preschool"
      ],
      "durationMinutes": 60,
      "bookingRequired": true
    },
    "tags": [],
    "photos": [],
    "status": "approved",
    "createdAt": "2026-08-02T09:29:03.631Z",
    "updatedAt": "2026-08-02T09:29:03.631Z"
  }
];
