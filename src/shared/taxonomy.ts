/**
 * 카테고리와 장소 속성은 "코드"가 아니라 "데이터"입니다.
 *
 * 운영하면서 사용자 피드백에 따라 카테고리나 속성을 추가·수정할 때
 * 코드 배포 없이 DB 문서만 바꾸면 되도록, 정의 자체를 저장 대상으로 둡니다.
 * 아래 상수들은 최초 1회 DB에 넣을 시드값일 뿐 진실의 출처가 아닙니다.
 */

export interface Category {
  /** DB·URL에서 쓰는 불변 식별자. 한번 정하면 바꾸지 않습니다. */
  slug: string;
  /** 사용자에게 보이는 한국어 이름. 이건 언제든 바꿔도 안전합니다. */
  label: string;
  iconKey: string;
  /** 실제 색상값이 아닌 토큰명. 색 결정은 ui 에이전트 몫입니다. */
  colorToken: string;
  order: number;
  isActive: boolean;
}

export type AttributeType = 'boolean' | 'text' | 'number' | 'select' | 'multiselect';

export interface AttributeOption {
  value: string;
  label: string;
}

export interface AttributeDefinition {
  key: string;
  label: string;
  type: AttributeType;
  /** select·multiselect에서만 사용합니다. */
  options?: AttributeOption[];
  /** 이 속성이 적용되는 카테고리. 빈 배열이면 전체 공통입니다. */
  categorySlugs: string[];
  order: number;
  isActive: boolean;
  /** 필터로 노출할지 여부. 상세 화면에서만 보여줄 속성은 false. */
  showInFilter: boolean;
}

export const INITIAL_CATEGORIES: Category[] = [
  { slug: 'restaurant', label: '레스토랑', iconKey: 'utensils', colorToken: 'category-restaurant', order: 1, isActive: true },
  { slug: 'cafe', label: '카페', iconKey: 'cup', colorToken: 'category-cafe', order: 2, isActive: true },
  { slug: 'museum', label: '뮤지엄·갤러리', iconKey: 'building-columns', colorToken: 'category-museum', order: 3, isActive: true },
  { slug: 'class', label: '베이비 클래스', iconKey: 'sparkles', colorToken: 'category-class', order: 4, isActive: true },
];

/**
 * categorySlugs가 빈 배열이면 전체 공통, 값이 있으면 그 카테고리에서만 쓰입니다.
 * 하이체어는 식당·카페에서만, 소요 시간은 뮤지엄·클래스에서만 의미가 있습니다.
 */
export const INITIAL_ATTRIBUTES: AttributeDefinition[] = [
  /*
   * 유모차 접근성은 카테고리마다 아예 다른 질문입니다.
   * 카페·식당에서는 계단과 무관하게 "좁아서 유모차를 못 들어가게 하는가"가 문제이고,
   * 뮤지엄·클래스에서는 "위층까지 엘리베이터로 갈 수 있는가"가 문제입니다.
   * 하나의 예/아니오로 합치면 둘 다 제대로 답하지 못합니다.
   */
  {
    key: 'strollerIndoor',
    label: '유모차 반입',
    type: 'select',
    options: [
      { value: 'welcome', label: '매장 안까지 가능' },
      { value: 'folded', label: '접어서 두고 이용' },
      { value: 'outside', label: '밖에 두어야 함' },
    ],
    categorySlugs: ['restaurant', 'cafe'],
    order: 1,
    isActive: true,
    showInFilter: true,
  },
  {
    key: 'liftAccess',
    label: '엘리베이터',
    type: 'select',
    options: [
      { value: 'lift', label: '엘리베이터 있음' },
      { value: 'groundFloor', label: '1층이라 계단 없음' },
      { value: 'stairsOnly', label: '계단만 있음' },
    ],
    categorySlugs: ['museum', 'class'],
    order: 1,
    isActive: true,
    showInFilter: true,
  },

  // ---- 전체 공통 ----
  { key: 'changingTable', label: '기저귀 갈이대', type: 'boolean', categorySlugs: [], order: 2, isActive: true, showInFilter: true },
  {
    key: 'ageBands',
    label: '적합 연령',
    type: 'multiselect',
    options: [
      { value: 'baby', label: '0~12개월' },
      { value: 'toddler', label: '1~2세' },
      { value: 'preschool', label: '3~5세' },
      { value: 'school', label: '6세 이상' },
    ],
    categorySlugs: [],
    order: 3,
    isActive: true,
    showInFilter: true,
  },

  // ---- 식당·카페 ----
  { key: 'highChair', label: '하이체어', type: 'boolean', categorySlugs: ['restaurant', 'cafe'], order: 4, isActive: true, showInFilter: true },
  { key: 'kidsMenu', label: '아이 메뉴', type: 'boolean', categorySlugs: ['restaurant', 'cafe'], order: 5, isActive: true, showInFilter: true },

  // ---- 식당·카페·뮤지엄 (클래스는 원래 시끄러운 곳이라 물을 필요가 없습니다) ----
  {
    key: 'noiseTolerance',
    label: '아이가 떠들어도 괜찮은 정도',
    type: 'select',
    options: [
      { value: 'relaxed', label: '전혀 눈치 안 보임' },
      { value: 'moderate', label: '보통' },
      { value: 'quiet', label: '조용히 해야 함' },
    ],
    categorySlugs: ['restaurant', 'cafe', 'museum'],
    order: 6,
    isActive: true,
    showInFilter: true,
  },

  // ---- 뮤지엄·클래스 ----
  { key: 'durationMinutes', label: '소요 시간(분)', type: 'number', categorySlugs: ['museum', 'class'], order: 7, isActive: true, showInFilter: false },
  { key: 'freeAdmission', label: '무료 입장', type: 'boolean', categorySlugs: ['museum'], order: 8, isActive: true, showInFilter: true },

  // ---- 베이비 클래스 ----
  { key: 'bookingRequired', label: '사전 예약 필수', type: 'boolean', categorySlugs: ['class'], order: 9, isActive: true, showInFilter: true },

  /*
   * 영국은 어디서든 수유하는 문화라 수유실 유무가 방문을 포기할 이유는 아닙니다.
   * 있으면 반가운 정보이므로 세부정보에만 표시하고 필터로는 만들지 않습니다.
   * 필터가 늘어날수록 정작 중요한 필터가 묻힙니다.
   */
  { key: 'nursingRoom', label: '수유 공간', type: 'boolean', categorySlugs: [], order: 10, isActive: true, showInFilter: false },
];
