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

export const INITIAL_ATTRIBUTES: AttributeDefinition[] = [
  { key: 'strollerAccess', label: '유모차 진입 가능', type: 'boolean', categorySlugs: [], order: 1, isActive: true, showInFilter: true },
  { key: 'changingTable', label: '기저귀 갈이대', type: 'boolean', categorySlugs: [], order: 2, isActive: true, showInFilter: true },
  { key: 'highChair', label: '하이체어', type: 'boolean', categorySlugs: ['restaurant', 'cafe'], order: 3, isActive: true, showInFilter: true },
  { key: 'kidsMenu', label: '아이 메뉴', type: 'boolean', categorySlugs: ['restaurant', 'cafe'], order: 4, isActive: true, showInFilter: false },
  {
    key: 'noiseTolerance',
    label: '아이가 떠들어도 괜찮은 정도',
    type: 'select',
    options: [
      { value: 'relaxed', label: '전혀 눈치 안 보임' },
      { value: 'moderate', label: '보통' },
      { value: 'quiet', label: '조용히 해야 함' },
    ],
    categorySlugs: [],
    order: 5,
    isActive: true,
    showInFilter: true,
  },
  { key: 'ageRange', label: '적합 연령', type: 'text', categorySlugs: [], order: 6, isActive: true, showInFilter: false },
];
