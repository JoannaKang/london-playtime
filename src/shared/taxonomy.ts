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
  /**
   * 핀을 어디에 맞춰야 하는지 알려주는 한 줄.
   *
   * 카테고리마다 "정확한 자리"의 뜻이 다릅니다. 카페는 가게 입구지만
   * 공원은 정문이 아니라 놀이터 자리입니다. 넓은 공원의 정문에 핀이 찍히면
   * 유모차로 십 분을 더 걸어야 합니다.
   *
   * 화면이 아니라 정의가 이걸 압니다. 화면에 슬러그별 분기를 두면
   * 카테고리 하나 늘 때마다 배포해야 합니다.
   */
  pinHint?: string;
  /**
   * 후기가 아직 없을 때 "이런 걸 적어주세요"라고 예를 드는 조각.
   *
   * 빈 화면에서 사람이 움직이는 건 없다는 사실 때문이 아니라 무엇을 쓰면
   * 되는지 알 때입니다. 그런데 그 "무엇"은 카테고리마다 다릅니다. 공원에서
   * 키즈 메뉴를 묻거나 카페에서 물놀이터를 물으면, 예시가 도움이 아니라
   * 이 서비스가 여기를 모른다는 증거가 됩니다.
   *
   * 조각만 담습니다. "…같은 건 가보기 전에는 알 수가 없어요"라는 뒷문장은
   * 화면이 갖습니다. 말투를 손볼 때 일곱 군데가 서로 어긋나면 안 됩니다.
   */
  reviewHint?: string;
  /**
   * 후기 입력칸의 예시 문장. reviewHint와 달리 완성된 문장입니다.
   *
   * reviewHint는 "무엇을 쓸까"에 답하고 이건 "어떻게 쓸까"에 답합니다.
   * 짧고 구체적인 한 줄을 보여줘야 사람들이 같은 길이로 씁니다.
   */
  reviewExample?: string;
  /**
   * 장소를 처음 등록할 때 「왜 좋았나요」 칸에 놓을 예시.
   *
   * reviewExample과 자리가 다릅니다. 저쪽은 이미 지도에 있는 곳에 후기를
   * 다는 자리이고, 이건 그 장소를 세상에 처음 올리는 자리입니다. 등록한
   * 사람이 곧 첫 후기 작성자는 아닙니다.
   *
   * 이 값이 없던 동안 폼은 카페 예시 한 줄을 모든 카테고리에 보여줬습니다.
   * 공원을 등록하는 사람도 "유모차를 끌고 들어가도 자리를 옮겨주고"를
   * 봤습니다 -- 예시가 도움이 아니라 이 서비스가 여기를 모른다는 증거가
   * 되는, reviewHint 주석이 경고한 바로 그 상태입니다.
   */
  summaryExample?: string;
  /** 무엇을 찍어야 도움이 되는지. 구글 지도가 이미 잘하는 사진은 우리가 이길 수 없습니다. */
  photoHint?: string;
}

export type AttributeType = 'boolean' | 'text' | 'number' | 'select' | 'multiselect';

/**
 * 이 값이 방문 결정에 어떻게 작용하는지.
 *
 * 색을 지정하는 값이 아니라 무게를 지정하는 값입니다. 어떻게 그릴지는
 * 화면이 정하되, "계단만 있음"이 나쁜 소식이라는 사실은 정의가 압니다.
 */
export type AttributeTone = 'positive' | 'caution' | 'negative' | 'neutral';

/**
 * 속성 묶음. Category와 같은 급의 정의 문서입니다.
 *
 * 묶음을 코드 상수로 두면 "어느 속성이 어느 묶음인지"를 바꿀 때마다 배포해야
 * 합니다. 정의를 데이터로 두면 운영 중에 묶음과 순서를 바꿀 수 있습니다.
 */
export interface AttributeGroup {
  slug: string;
  /**
   * 화면에 나갈 제목.
   *
   * 명사로 씁니다. 한때 동사였습니다 — "접근성"이라는 업계 용어를 피하려고
   * "들어가기"라고 했습니다. 그 판단은 제목이 작고 조용한 라벨이던 시절의
   * 것입니다. 지금은 굵은 제목에 구분선까지 붙어서, 그 자리에 동사가 오면
   * 무엇에 관한 칸인지가 아니라 독자에게 하는 지시로 읽힙니다.
   * "가기 전에"가 특히 그랬습니다.
   *
   * 그렇다고 "접근성"으로 돌아가지는 않습니다. 명사이면서 생활어인
   * "들어가는 길"이 그 사이입니다.
   */
  label: string;
  /** 이 묶음이 답하는 질문. 화면 낭독과 운영 문서에 씁니다. */
  question?: string;
  iconKey?: string;
  order: number;
  isActive: boolean;
}

export interface AttributeOption {
  value: string;
  /**
   * 그 자체로 뜻이 통하는 문장. 요약 줄과 필터 칩에 씁니다.
   *
   * CSV 가져오기가 이 문구로 값을 찾으므로, 바꾸면 이미 채워둔 시트가
   * 통째로 오류가 됩니다. 짧은 표현이 필요하면 shortLabel을 쓰세요.
   */
  label: string;
  /** 라벨이 이미 옆에 있을 때 쓸 짧은 말. 없으면 label을 씁니다. */
  shortLabel?: string;
  tone?: AttributeTone;
  /**
   * 이 값을 필터 칩으로 그릴 때 쓸 문구. 없으면 칩이 되지 않습니다.
   *
   * **칩에는 칸이 하나뿐이라 이름과 답 중 하나만 실립니다.** 시트는
   * 「입장료 / 무료」로 둘 다 보여주지만 칩은 그럴 수 없고, 필터에서 뜻을
   * 지는 쪽은 답입니다 -- 「예약」이라고 쓴 칩은 예약이 필요한 곳을 남길
   * 것처럼 보이는데 정작 걸러지는 값은 「필요 없음」입니다. 그래서
   * label을 그대로 쓰지 않고 답을 담은 문구를 여기 따로 적습니다.
   *
   * **이 칸이 있다는 것 자체가 「칩 줄에 올린다」는 뜻입니다.** 켜고 끄는
   * 값을 따로 두지 않는 이유는, 둘이 어긋난 상태(문구는 있는데 안 그림)가
   * 무엇을 뜻하는지 아무도 못 정하기 때문입니다.
   *
   * tone으로 대신하지 않습니다. tone은 「무게」를 말하는 값이라
   * (`AttributeTone` 주석) 필터 규칙으로 겸용하면 나중에 누가 색 문제로
   * tone 하나를 바꾸는 순간 필터가 조용히 바뀝니다. 실제로 positive가
   * 둘인 속성(`liftAccess`)과 positive가 false 쪽인 속성(`bookingRequired`)이
   * 이미 있습니다.
   */
  filterChip?: string;
}

export interface BooleanDisplayValue {
  text: string;
  tone?: AttributeTone;
  /** 필터 칩 문구. 규칙은 `AttributeOption.filterChip`과 같습니다. */
  filterChip?: string;
}

/** 예/아니오를 사람 말로 바꾸는 규칙. "무료 입장 / 없음"은 말이 아닙니다. */
export interface BooleanDisplay {
  true: BooleanDisplayValue;
  false: BooleanDisplayValue;
}

/** 숫자를 사람 말로 바꾸는 규칙. */
export interface NumberFormat {
  /** 저장된 값의 단위. 'minute', 'gbp' 등 문자열로 열어둡니다. */
  storedUnit: string;
  /** 화면이 아는 표현 방식. 모르는 값이 오면 suffix 방식으로 내려앉습니다. */
  style?: 'duration' | 'currency' | 'count';
  /** style이 없거나 화면이 모를 때 값 뒤에 붙일 말. 예: '명', '층' */
  suffix?: string;
  /**
   * 어림값으로 읽히게 "쯤"을 붙일지.
   * 크라우드소싱 데이터의 120분은 측정값이 아니라 짐작입니다.
   * "2시간"은 정확해 보이고 "2시간쯤"은 정직합니다.
   */
  approximate?: boolean;
  /**
   * 받아들일 값의 범위. 둘 다 그 값을 포함합니다.
   *
   * 여기 두는 이유는 속성마다 말이 되는 범위가 다르기 때문입니다. 머무는 시간의
   * 600분과 층수의 600은 전혀 다른 이야기입니다. 화면 코드에 숫자를 박으면
   * 속성 하나 늘 때마다 배포해야 하고, 결국 아무 검사도 없는 쪽으로 흘러갑니다.
   *
   * 없으면 유한한 숫자면 다 받습니다.
   */
  min?: number;
  max?: number;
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

  /** 어느 묶음에 속하는지. AttributeGroup.slug를 가리킵니다. */
  groupSlug?: string;
  /**
   * 상세 시트 맨 위 요약 줄에 올릴 후보인지.
   * 필터 바 노출 여부인 showInFilter와는 별개입니다. 값이 서로 달라도 됩니다.
   */
  importance?: 'primary' | 'secondary';
  booleanDisplay?: BooleanDisplay;
  numberFormat?: NumberFormat;
  /**
   * 아직 아무도 확인하지 않았을 때도 회색 줄로 노출할지.
   * 모른다는 사실 자체가 위험 신호인 속성에만 켭니다.
   */
  showWhenUnknown?: boolean;
  /** 상세 격자에서 한 칸을 쓸지 한 줄을 다 쓸지. 없으면 타입에서 유도합니다. */
  displaySpan?: 'half' | 'full';
}

/**
 * 부모가 시트를 열었을 때 머릿속에서 실제로 도는 순서입니다.
 *
 * 못 들어가면 나머지가 전부 무의미하므로 "들어가는 길"이 먼저입니다.
 * "알아둘 점"은 이미 가기로 마음먹은 다음의 정보라 마지막입니다.
 */
export const INITIAL_ATTRIBUTE_GROUPS: AttributeGroup[] = [
  {
    slug: 'access',
    label: '들어가는 길',
    question: '유모차를 끌고 들어갈 수 있나요?',
    iconKey: 'door',
    order: 1,
    isActive: true,
  },
  {
    slug: 'care',
    label: '아이 돌봄',
    question: '안에서 기저귀 갈고 먹일 수 있나요?',
    iconKey: 'baby',
    order: 2,
    isActive: true,
  },
  /*
   * "그곳에서 아이가 뭘 하나"를 따로 뗍니다.
   *
   * 원래 이 항목들은 '알아둘 점'에 있었습니다. 그 묶음이 "가기 전에 준비할
   * 것"이었을 때는 맞았는데, 공원과 도서관을 넣으면서 성격이 다른 것들이
   * 한 자루에 섞였습니다. 같은 제목 아래에서 클래스는 "예약하고 가라"를,
   * 공원은 "여기 모래밭 있다"를 말하고 있었습니다.
   *
   * 둘 다 정확히 부를 수 있는 이름이 한국어에 없어서 이름을 세 번 고쳤습니다.
   * 고칠 것은 이름이 아니라 묶음이었습니다.
   *
   * 무엇보다 공원에서 모래놀이와 물놀이는 그날 목적지를 정하는 정보입니다.
   * "그 밖의 것" 자루에 두면 훑는 눈이 건너뜁니다.
   */
  {
    slug: 'play',
    label: '놀거리',
    question: '아이가 여기서 뭘 하나요?',
    iconKey: 'ball',
    order: 3,
    isActive: true,
  },
  {
    slug: 'plan',
    label: '알아둘 점',
    question: '준비할 게 있나요, 얼마나 걸리나요?',
    iconKey: 'clock',
    order: 4,
    isActive: true,
  },
];

/*
 * 처음 넷은 모두 실내 상업 공간이었습니다. 돈을 쓰러 가는 곳만 있고
 * 하루를 실제로 굴러가게 하는 무료 공공 공간이 빠져 있었습니다.
 *
 * 공원과 놀이터를 하나로 둡니다. 런던 공원은 대부분 안에 놀이터가 있어서
 * 나누면 같은 장소를 두 번 등록하거나, 등록하다 어느 쪽인지 몰라 멈춥니다.
 * 놀이터만 찾는 사람은 모래놀이·물놀이·연령 속성으로 걸러낼 수 있습니다.
 *
 * 그래서 이름이 「공원·야외놀이터」입니다. 「놀이터」라고만 하면 실내
 * 놀이시설이 들어올 자리가 생길 때 칩 줄에 놀이터가 둘이 되고, 왜 둘인지가
 * 이름에 없습니다. 「야외」 두 글자가 그 질문에 미리 답합니다 -- 갈리는
 * 기준은 규모도 요금도 아니고 지붕이 있느냐입니다.
 */
export const INITIAL_CATEGORIES: Category[] = [
  {
    slug: 'restaurant',
    label: '레스토랑',
    iconKey: 'utensils',
    colorToken: 'category-restaurant',
    order: 1,
    isActive: true,
    pinHint: '핀이 가게 입구에 있나요? 지도를 움직여 맞춰주세요.',
    reviewHint: '키즈 메뉴가 있는지, 테이블 사이가 넉넉한지',
    summaryExample: '유모차를 끌고 들어가도 자리를 옮겨주고, 아이 의자가 넉넉해요.',
    reviewExample: '예) 키즈 메뉴는 없지만 파스타를 작은 그릇에 나눠줬어요.',
    photoHint: '유모차 끌고 들어가는 문이요. 문턱이나 계단이 보이면 가장 도움이 돼요.',
  },
  {
    slug: 'cafe',
    label: '카페',
    iconKey: 'cup',
    colorToken: 'category-cafe',
    order: 2,
    isActive: true,
    pinHint: '핀이 가게 입구에 있나요? 지도를 움직여 맞춰주세요.',
    reviewHint: '키즈 메뉴가 있는지, 테이블 사이가 넉넉한지',
    summaryExample: '테이블 사이가 넓어서 유모차를 옆에 세워둘 수 있어요.',
    reviewExample: '예) 유모차 끌고 들어가는 문이 좁아요. 접어서 들고 가면 돼요.',
    photoHint: '유모차 끌고 들어가는 문이요. 문턱이나 계단이 보이면 가장 도움이 돼요.',
  },
  {
    slug: 'museum',
    label: '뮤지엄·갤러리',
    iconKey: 'building-columns',
    colorToken: 'category-museum',
    order: 3,
    isActive: true,
    // 큰 건물은 문이 여럿입니다. 유모차로 들어갈 수 있는 문이 따로 있으면
    // 그쪽이 맞습니다.
    pinHint: '핀이 입구에 있나요? 들어가는 문이 여럿이면 유모차로 들어갈 문에 맞춰주세요.',
    reviewHint: '아이 친화적 전시가 있는지, 전시 공간 안에서 유모차 이동이 편한지',
    summaryExample: '아이가 직접 만져보는 전시가 많고, 유모차로 다 돌 수 있어요.',
    reviewExample: '예) 2층 전시는 아이가 직접 만져볼 수 있어요. 유모차는 1층에 두고 올라가요.',
    photoHint: '유모차로 들어가는 문과 유모차 두는 곳이요.',
  },
  {
    slug: 'class',
    /*
     * 아이 극장을 여기서 받습니다. 나머지 일곱이 장소 종류(그냥 가면 되는 곳)인데
     * 이 하나만 프로그램(예약하고 시간 맞춰 가는 것)이라, 아이 연극은 새 칸이
     * 아니라 원래 이 칸의 식구입니다. 속성 일곱 개가 그대로 맞습니다.
     *
     * 「극장」이 아니라 「공연」인 이유는 한국어에서 극장이 영화관까지
     * 포함해서입니다("극장에 영화 보러 간다"). 영화관은 이 지도에서 빼기로
     * 했으니 이름이 그 약속을 하면 안 됩니다.
     *
     * 「베이비」를 뺀 것은 아이 연극이 유아·미취학 대상이라 그 말이 더 이상
     * 못 지키는 약속이 되기 때문입니다.
     */
    label: '클래스·공연',
    iconKey: 'music-notes',
    colorToken: 'category-class',
    order: 4,
    isActive: true,
    pinHint: '핀이 수업·공연이 열리는 건물 입구에 있나요? 지도를 움직여 맞춰주세요.',
    reviewHint: '어느 나이부터 할 만한지, 한 번에 몇 분인지',
    summaryExample: '한 번에 30분인데 돌쟁이도 끝까지 앉아 있어요. 중간에 나가도 눈치 안 줘요.',
    reviewExample: '예) 6개월부터 받는데 실제로는 돌 즈음이 제일 잘 놀아요. 유모차는 로비에 두고 들어가요.',
    photoHint: '건물 입구와 유모차 두는 곳이요.',
  },
  {
    slug: 'park',
    label: '공원·야외놀이터',
    iconKey: 'tree',
    colorToken: 'category-park',
    order: 5,
    isActive: true,
    /*
     * 공원은 정문이 아닙니다. 런던 공원은 넓어서 정문에 핀이 찍히면
     * 유모차를 밀고 한참을 더 걸어야 합니다. 찾아가는 목적지는 공원이 아니라
     * 놀이터고, 피크닉하러 간다면 그 자리입니다.
     */
    pinHint: '공원이 넓으면 정문 말고 놀이터 자리에 맞춰주세요. 피크닉하기 좋은 자리라면 그쪽도 좋아요.',
    reviewHint: '물놀이터가 열었는지, 가까운 데 화장실이 있는지',
    summaryExample: '놀이터가 울타리로 막혀 있어서 뛰어다녀도 마음이 놓여요.',
    reviewExample: '예) 입구에 계단 세 칸 있어요. 유모차는 옆 램프로 돌아가면 돼요.',
    photoHint: '놀이터 자리나 피크닉하기 좋은 자리요. 어느 문으로 들어가면 가까운지도 좋아요.',
  },
  /*
   * 지붕 있는 놀거리. 레저센터의 유아풀·소프트플레이와 사설 소프트플레이.
   *
   * 공원 바로 뒤에 둡니다. 「공원·야외놀이터」와 「실내놀이터」가 칩 줄에서
   * 붙어야 지붕의 유무라는 대비가 눈에 보입니다. 비 오는 날과 맑은 날의
   * 갈림이 이 서비스에서 가장 큰 갈림인데, 그 둘이 멀리 떨어져 있으면
   * 고르는 사람이 둘을 한 질문으로 못 봅니다.
   *
   * 칠드런센터는 여기 넣지 않았습니다. 자치구 등록이 필요하고 동네 주민만
   * 가는 곳이라 "남이 읽고 움직일 수 있는 추천 이유"가 안 나옵니다.
   * 그건 지도가 아니라 글이 답할 질문입니다.
   */
  {
    slug: 'indoorplay',
    label: '실내놀이터',
    iconKey: 'slide-rungs',
    colorToken: 'category-indoorplay',
    order: 6,
    isActive: true,
    /*
     * 레저센터와 쇼핑몰 안에 들어 있는 곳이 많습니다. 시설 이름과 건물
     * 이름이 달라서(마카로니펭귄 배터시 = Battersea Power Station 안의
     * 한 유닛) 유닛까지 맞추는 것은 GPS 정밀도 밖입니다. 건물 입구가
     * 실용적인 상한입니다.
     */
    pinHint: '레저센터·쇼핑몰 안에 있으면 그 건물에서 유모차로 들어가는 입구에 맞춰주세요.',
    /*
     * 요금과 한 타임 길이를 여기서 지목합니다.
     *
     * 둘 다 속성으로 두지 않기로 한 것들입니다. 요금은 같은 시설이
     * 나이·시간대·요일·주민 여부로 네 구간에 다 걸쳐서, 구간 하나를
     * 고르게 하면 틀린 값이 정의의 권위를 입습니다. 산문은 "아이 하나에"
     * 같은 조건을 함께 쓸 수 있어서 낡아도 정직합니다.
     *
     * 정의에서 뺐는데 산문이 안 받으면 그냥 정보를 잃는 것이라,
     * 이 한 줄이 그 판단의 마무리입니다.
     */
    reviewHint: '아이 한 명에 얼마인지, 한 타임이 몇 분인지',
    summaryExample: '비 오는 날 두 시간이 그냥 가요. 아기 자리가 따로 있어서 좋았어요.',
    reviewExample: '예) 한 타임 한 시간이고 아이 하나에 £8이었어요. 양말 필수라 없으면 매점에서 사야 해요.',
    /*
     * 요금표를 첫째로 둡니다. 나이·시간대별로 갈려서 글로 못 담는 것을
     * 한 장이 통째로 담고, 요금표는 구글 지도에 안 올라옵니다.
     * 놀이방 안 사진은 그 시설 인스타가 이미 우리보다 잘 찍습니다.
     */
    photoHint: '입구의 요금표요. 수영장이 있으면 탈의실에 아이 앉히는 자리가 있는지도 도움이 돼요.',
  },
  {
    slug: 'library',
    label: '도서관',
    iconKey: 'book',
    colorToken: 'category-library',
    order: 7,
    isActive: true,
    pinHint: '핀이 도서관 입구에 있나요? 어린이 공간이 다른 층이어도 입구에 맞춰주세요.',
    reviewHint: '어린이 공간이 몇 층인지, 라임타임이 언제인지',
    summaryExample: '어린이 층은 떠들어도 아무도 눈치 안 줘요. 매트에 앉아 놀아요.',
    reviewExample: '예) 어린이 책은 지하 1층이에요. 라임타임은 수요일 오전 열한 시예요.',
    photoHint: '어린이 공간이 어디인지, 몇 층인지 보이면 좋아요.',
  },
  {
    slug: 'shopping',
    /*
     * 「쇼핑몰·백화점」이었습니다. 유아용품 소품샵을 올리고 싶다는 요청이
     * 있었고, 그런 가게는 이름에 자기 자리가 없었습니다. 큰 건물만 받는
     * 이름을 걸어두면 작은 가게는 제출 폼 앞에서 돌아갑니다.
     */
    label: '쇼핑',
    iconKey: 'bag',
    colorToken: 'category-shopping',
    order: 8,
    isActive: true,
    /*
     * 물건을 사러만 가는 곳이 아닙니다. 몰과 백화점은 비 오는 날과 더운 날의
     * 실내 목적지고, 수유실과 기저귀 갈이대가 제대로 갖춰진 몇 안 되는 곳이며,
     * 유모차로 다니기가 어디보다 편합니다.
     *
     * 작은 가게는 정반대의 이유로 알아야 합니다. 문턱과 통로가 좁아서
     * 유모차째 들어갈 수 있는지가 갈 수 있느냐를 정합니다. 그래서 문구는
     * 둘 중 하나만 고르지 않고 양쪽이 답할 수 있는 것을 묻습니다.
     */
    pinHint: '건물이 크면 유모차로 들어가기 좋은 입구에 맞춰주세요.',
    reviewHint: '유모차로 들어갈 수 있는지, 수유실이나 기저귀 갈이대가 있는지',
    summaryExample: '가게가 작은데 유모차째 들어가요. 아이 옷이 한쪽에 모여 있어요.',
    reviewExample: '예) 문턱이 없어서 유모차로 그냥 들어가요. 수유실은 같은 층 화장실 옆이에요.',
    photoHint: '유모차로 들어가는 문이요. 수유실이 있으면 그것도요.',
  },
];

/**
 * categorySlugs가 빈 배열이면 전체 공통, 값이 있으면 그 카테고리에서만 쓰입니다.
 * 하이체어는 식당·카페에서만, 소요 시간은 뮤지엄·클래스에서만 의미가 있습니다.
 */
export const INITIAL_ATTRIBUTES: AttributeDefinition[] = [
  /*
   * ---- 들어가는 길 ----
   *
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
      { value: 'welcome', label: '매장 안까지 가능', shortLabel: '안까지 가능', tone: 'positive' },
      { value: 'folded', label: '접어서 두고 이용', shortLabel: '접어야 함', tone: 'caution' },
      { value: 'outside', label: '밖에 두어야 함', shortLabel: '밖에 둬야 함', tone: 'negative' },
    ],
    categorySlugs: ['restaurant', 'cafe'],
    order: 1,
    isActive: true,
    showInFilter: true,
    groupSlug: 'access',
    importance: 'primary',
  },
  /*
   * 유모차 반입 바로 뒤입니다. 둘 다 "내 유모차가 저 안에 있을 수 있나"를
   * 묻는데, 답이 대수가 하나일 때와 여럿일 때 갈립니다. 붙여둬야 그 대비가
   * 한 덩어리로 읽힙니다.
   *
   * ---- 이름이 묶음의 기준을 스스로 말해야 합니다 ----
   *
   * 처음에는 「여럿이 모이기」였습니다. 갈리는 기준이 유모차 대수라
   * 「들어가는 길」에 넣었는데, 그 사정을 모르는 사람에게는 이 항목이
   * 왜 거기 있는지가 안 보였습니다.
   *
   * 묶음에 붙은 질문(「유모차를 끌고 들어갈 수 있나요?」)이 답을 갖고
   * 있는데 **시트가 그 질문을 안 그립니다.** 제목만 보이니 기준이 화면에
   * 없고, 배치가 임의로 읽힙니다. 그래서 이름이 그 침묵을 메웁니다 --
   * 「유모차 여러 대」는 자기가 왜 유모차 반입 옆에 있는지를 말합니다.
   *
   * 「그룹 모임」으로 안 하는 이유도 같습니다. 그 말은 인원수를 묻는
   * 것처럼 들리는데, 실제로 갈리는 것은 사람 수가 아니라 유모차가
   * 차지하는 자리입니다.
   *
   * 예약 여부는 선택지에 넣지 않았습니다. 「미리 얘기하면 된다」는 다녀온
   * 사람이 대개 모르는 값이고(그냥 갔으면 확인할 일이 없습니다), 모르는
   * 것을 고르게 하면 추측이 정의의 권위를 입습니다. 그건 산문이 받습니다.
   */
  {
    key: 'groupTable',
    label: '유모차 여러 대',
    type: 'select',
    options: [
      /*
       * 긴 쪽은 손대지 않았습니다.
       *
       * label은 「그 자체로 뜻이 통하는 문장」이라는 계약이 붙어 있고,
       * CSV 가져오기가 이 문구로 값을 찾습니다. 승인 카드도 항목 이름
       * 없이 답만 알약에 담아서 혼자 서야 합니다.
       *
       * 바뀐 것은 짧은 쪽입니다. 시트는 이름 아래 값을 두는데 「유모차
       * 여러 대 / 여럿 가능」은 같은 말을 두 번 하는 셈이라, 이름이
       * 이미 말한 것을 빼고 답만 남깁니다.
       */
      {
        value: 'roomy',
        label: '유모차 여러 대 세우고 앉을 수 있음',
        shortLabel: '가능',
        tone: 'positive',
        /*
         * 셋 중 이 하나만 칩이 됩니다. 「두어 대까지는 괜찮음」을 칩으로
         * 두면 여럿이 만날 곳을 찾는 사람에게 반쯤 맞는 답을 섞어 주게
         * 되는데, 칩은 켜거나 끄는 물건이라 「반쯤」을 표현할 자리가 없습니다.
         */
        filterChip: '단체모임 가능',
      },
      { value: 'some', label: '두어 대까지는 괜찮음', shortLabel: '두어 대까지', tone: 'caution' },
      { value: 'tight', label: '여럿이 앉기는 어려움', shortLabel: '어려움', tone: 'negative' },
    ],
    categorySlugs: ['restaurant', 'cafe'],
    order: 2,
    isActive: true,
    showInFilter: true,
    groupSlug: 'access',
    /*
     * 접지 않습니다. 다녀온 사람은 자리를 눈으로 봤으니 확실히 알지만,
     * 접어두면 적을 일 자체가 없습니다. 그러면 정작 여럿이 만날 곳을
     * 찾을 때 필터에 값이 하나도 안 걸립니다.
     */
    importance: 'primary',
  },
  {
    key: 'liftAccess',
    label: '엘리베이터',
    type: 'select',
    options: [
      { value: 'lift', label: '엘리베이터 있음', shortLabel: '있음', tone: 'positive' },
      { value: 'groundFloor', label: '1층이라 계단 없음', shortLabel: '1층, 계단 없음', tone: 'positive' },
      { value: 'stairsOnly', label: '계단만 있음', shortLabel: '계단만', tone: 'negative' },
    ],
    categorySlugs: ['museum', 'class', 'shopping'],
    order: 1,
    isActive: true,
    showInFilter: true,
    groupSlug: 'access',
    importance: 'primary',
    // 엘리베이터가 있는지 모른다는 사실 자체가 유모차를 끄는 사람에겐 위험 신호입니다.
    showWhenUnknown: true,
  },
  /*
   * 실내놀이터에는 엘리베이터를 묻지 않습니다.
   *
   * 여긴 유모차를 입구에 세우고 신발을 벗고 들어가는 곳이라, 다녀온
   * 사람도 자기가 안 간 층의 엘리베이터는 대개 못 봅니다. 못 본 것을
   * 펼쳐 물으면 추측으로 채워지고, 추측으로 채운 "있음"은 유모차를 끌고
   * 헛걸음하게 만듭니다.
   *
   * 여기서 진짜 갈리는 것은 층이 아니라 "유모차를 어디 두느냐"입니다.
   * 나중에 후기에 그 말이 쌓이면 그때 따로 만드는 편이 맞습니다.
   * 지금 만들면 그 축이 실제로 갈리는지 모르는 채로 만드는 것이라,
   * 울타리 속성을 뺐을 때와 같은 실수가 됩니다.
   */

  // ---- 아이 돌봄 ----
  /*
   * 도서관에서 이것이 첫 질문입니다. 어린이 공간이 없으면 유모차로 들어갈 수
   * 있어도 갈 이유가 없고, 있으면 나머지가 조금 아쉬워도 갑니다.
   *
   * 층으로 나뉜 곳과 방으로 나뉜 곳은 아이를 데리고 있는 경험이 다릅니다.
   * 한 층을 통째로 쓰면 뛰어다녀도 되고, 구석의 책장 몇 칸이면 결국
   * 조용히 시켜야 합니다.
   */
  {
    key: 'kidsArea',
    label: '어린이 공간',
    type: 'select',
    options: [
      { value: 'dedicated', label: '어린이 전용 층·공간', shortLabel: '전용 공간', tone: 'positive' },
      { value: 'corner', label: '어린이 책 코너 정도', shortLabel: '코너만', tone: 'caution' },
      { value: 'none', label: '따로 없음', shortLabel: '없음', tone: 'negative' },
    ],
    categorySlugs: ['library'],
    order: 1,
    isActive: true,
    showInFilter: true,
    groupSlug: 'care',
    importance: 'primary',
    showWhenUnknown: true,
  },
  {
    key: 'changingTable',
    label: '기저귀 갈이대',
    type: 'boolean',
    categorySlugs: [],
    order: 2,
    isActive: true,
    showInFilter: true,
    groupSlug: 'care',
    // 카테고리를 불문하고 아이를 데리고 나가면 반드시 부딪히는 문제입니다.
    importance: 'primary',
    booleanDisplay: {
      true: { text: '있음', tone: 'positive' },
      false: { text: '없음', tone: 'negative' },
    },
  },
  {
    key: 'highChair',
    label: '하이체어',
    type: 'boolean',
    categorySlugs: ['restaurant', 'cafe'],
    order: 4,
    isActive: true,
    showInFilter: true,
    groupSlug: 'care',
    importance: 'primary',
    booleanDisplay: {
      true: { text: '있음', tone: 'positive' },
      false: { text: '없음', tone: 'negative' },
    },
  },
  /*
   * 카페·식당은 있는 것이 당연해서 묻지 않지만 공원은 아닙니다. 없는 곳이
   * 흔하고, 기저귀를 갈 데가 없으면 머무는 시간이 통째로 정해집니다.
   * 기저귀 갈이대는 이미 공통 속성이라 함께 따라옵니다.
   */
  {
    key: 'parkToilet',
    label: '화장실',
    type: 'boolean',
    categorySlugs: ['park'],
    order: 4,
    isActive: true,
    showInFilter: true,
    groupSlug: 'care',
    importance: 'primary',
    booleanDisplay: {
      true: { text: '있음', tone: 'positive' },
      false: { text: '없음', tone: 'negative' },
    },
    showWhenUnknown: true,
  },
  {
    key: 'kidsMenu',
    label: '아이 메뉴',
    type: 'boolean',
    categorySlugs: ['restaurant', 'cafe'],
    order: 5,
    isActive: true,
    showInFilter: true,
    groupSlug: 'care',
    importance: 'secondary',
    booleanDisplay: {
      true: { text: '있음', tone: 'positive' },
      false: { text: '없음', tone: 'neutral' },
    },
  },
  /*
   * 실내에 머물러야 하는 곳에서는 이게 머무는 시간을 정합니다.
   *
   * 런던은 에어컨이 있는 게 당연하지 않습니다. 오래된 건물이 많고 여름이
   * 짧다는 이유로 안 넣은 곳이 흔한데, 그래서 있고 없고가 실제로 갈립니다.
   * 더운 날 아이를 데리고 들어갔다가 아이가 늘어지면 삼십 분 만에 나옵니다.
   *
   * 공원에는 묻지 않습니다. 실내가 아닌 곳에서는 답이 없는 질문입니다.
   */
  {
    key: 'airConditioning',
    label: '에어컨',
    type: 'boolean',
    categorySlugs: ['restaurant', 'cafe', 'museum', 'class', 'library', 'shopping', 'indoorplay'],
    order: 3,
    isActive: true,
    showInFilter: true,
    groupSlug: 'care',
    /*
     * 접지 않고 먼저 보여줍니다. 새로 만든 속성은 접어두면 아무도 안 적고,
     * 안 적히면 아무도 안 봅니다. 실내 카테고리는 이걸로 먼저 보여줄
     * 질문이 넷이 되는데, 상한 안입니다.
     */
    importance: 'primary',
    booleanDisplay: {
      /*
       * 칩 문구가 항목 이름과 같습니다. 여기서는 그래도 됩니다 --
       * 「에어컨」은 이름이면서 답으로도 읽히니까요. 이름을 그대로 써도
       * 되는 속성이 있을 뿐, 이름을 쓰는 것이 규칙은 아닙니다.
       */
      true: { text: '있음', tone: 'positive', filterChip: '에어컨' },
      // 없다고 안 갈 이유는 아닙니다. 더운 날에만 걸립니다.
      false: { text: '없음', tone: 'neutral' },
    },
  },
  /*
   * 영국은 어디서든 수유하는 문화라 수유실 유무가 방문을 포기할 이유는 아닙니다.
   * 있으면 반가운 정보이므로 세부정보에만 표시하고 필터로는 만들지 않습니다.
   * 없다는 답에 negative가 아니라 neutral을 준 것도 같은 이유입니다.
   */
  {
    key: 'nursingRoom',
    label: '수유 공간',
    type: 'boolean',
    categorySlugs: [],
    order: 10,
    isActive: true,
    showInFilter: false,
    groupSlug: 'care',
    importance: 'secondary',
    booleanDisplay: {
      true: { text: '있음', tone: 'positive' },
      false: { text: '없음', tone: 'neutral' },
    },
  },

  /*
   * ---- 놀거리와 알아둘 점 ----
   *
   * 아래 구역은 두 묶음이 섞여 있습니다. 이 파일에서의 줄 순서는 읽기
   * 편하려고 둔 것일 뿐, 화면이 보는 것은 각 속성의 groupSlug입니다.
   * 피크닉 테이블과 음수대는 여기 적혀 있지만 '아이 돌봄'으로 갑니다 —
   * 앉아서 먹이고 물병 채우는 일은 놀거리가 아니라 돌봄입니다.
   */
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
    groupSlug: 'plan',
    importance: 'secondary',
    // 연령대를 여러 개 고르면 길어져서 옆 칸을 밀어냅니다. 자기 줄을 줍니다.
    displaySpan: 'full',
  },
  /*
   * 공원끼리 가르는 것은 안전이 아니라 시설입니다.
   *
   * 처음에는 울타리를 첫 질문으로 뒀는데, 런던 놀이터는 사실상 다 막혀
   * 있습니다. 모든 곳에서 답이 같은 질문은 고를 때 아무 도움이 안 되고
   * 폼에서 자리만 차지합니다. 실제로 아이를 데리고 세 곳을 돌아본
   * 관찰에서 나온 정정입니다.
   *
   * 모래는 사철 있고 물놀이는 여름에만 엽니다. 오늘 어디로 갈지 정할 때
   * 더 믿을 만한 쪽은 모래라, 이쪽이 앞자리를 갖습니다.
   */
  {
    key: 'sandPlay',
    label: '모래놀이',
    type: 'boolean',
    categorySlugs: ['park'],
    order: 1,
    isActive: true,
    showInFilter: true,
    groupSlug: 'play',
    importance: 'primary',
    booleanDisplay: {
      true: { text: '있음', tone: 'positive', filterChip: '모래놀이' },
      // 없다고 안 갈 이유는 아닙니다. 있으면 그곳을 고를 이유가 됩니다.
      false: { text: '없음', tone: 'neutral' },
    },
  },
  /*
   * 모래와 같은 무게입니다. 여름에는 이것 하나로 그날 어디 갈지가 정해지고,
   * 갈아입힐 옷과 수건을 챙길지도 여기서 갈립니다.
   *
   * 처음에는 "여름에만 열어서 덜 믿을 만하다"는 이유로 뒤에 뒀는데,
   * 거꾸로였습니다. 여름에 유용하다는 것이 뒤로 미룰 이유가 아니라
   * 앞으로 당길 이유입니다. 낡기 쉽다는 것은 무게의 문제가 아니라
   * 언제 확인됐는지를 함께 보여줄 이유입니다.
   */
  {
    key: 'kidsPool',
    /*
     * 이름이 「수영장」이고 답이 「아기 풀 있음」입니다. 거꾸로 두면 안 됩니다.
     *
     * 소프트플레이 문맥에서 「풀」은 볼풀입니다. 항목 이름을 「아이 풀」로
     * 두면 시트에 뜬 「아이 풀 있음」을 읽고 절반은 공을 떠올립니다.
     *
     * 예/아니오로 두지 않는 이유는 25m 레인풀과 무릎 높이 풀이 같은 답이
     * 되기 때문입니다. 그 둘은 아이를 데려갈 수 있느냐가 갈립니다.
     *
     * 세 번째가 그냥 「없음」이 아니라 「수영장 없음」인 이유도 같습니다.
     * 이 카테고리는 수영장이 아예 없는 곳이 다수라, 「없음」이면
     * "성인 풀만 있고 아이 풀이 없다"로도 읽혀 두 장소가 같은 답을 답니다.
     */
    label: '수영장',
    type: 'select',
    options: [
      {
        value: 'toddlerPool',
        label: '아기용 얕은 풀 따로 있음',
        shortLabel: '아기 풀 있음',
        tone: 'positive',
      },
      { value: 'shallowEnd', label: '큰 풀에 얕은 쪽만', shortLabel: '얕은 쪽만', tone: 'caution' },
      { value: 'none', label: '수영장 없음', shortLabel: '없음', tone: 'neutral' },
    ],
    categorySlugs: ['indoorplay'],
    /*
     * order 1이고 배열에서 softPlay 바로 앞입니다. 정렬이 안정 정렬이라
     * 이 배열 순서가 그대로 화면 순서가 됩니다 -- 여기서는 의도적으로
     * 그 성질에 기댑니다. 두 select가 붙어 있어야 "이 둘 중 뭐가 있나"가
     * 한 덩어리로 읽히고, 사이에 예/아니오 칸이 끼면 그 연결이 끊깁니다.
     */
    order: 1,
    isActive: true,
    showInFilter: true,
    groupSlug: 'play',
    /*
     * 나서기 전에 답이 있어야 하는 유일한 질문입니다. 수영복·수건·수영
     * 기저귀를 챙기느냐가 여기서 갈립니다. 그리고 다녀온 사람은 확실히
     * 압니다 -- 물에 들어갔거나 안 갔거나입니다.
     */
    importance: 'primary',
  },
  {
    key: 'softPlay',
    label: '소프트플레이',
    type: 'select',
    options: [
      {
        value: 'separate',
        label: '어린 아이 자리가 따로 있음',
        shortLabel: '아기 자리 따로',
        tone: 'positive',
      },
      { value: 'mixed', label: '큰 아이들과 한 공간', shortLabel: '같이 씀', tone: 'caution' },
      { value: 'none', label: '소프트플레이 없음', shortLabel: '없음', tone: 'neutral' },
    ],
    categorySlugs: ['indoorplay'],
    order: 1,
    isActive: true,
    showInFilter: true,
    groupSlug: 'play',
    /*
     * 선택지에 나이를 적지 않습니다. 실제 경계가 곳마다 다릅니다 --
     * under-2로 나눈 곳, under-5로 나눈 곳, 시설 전체가 under-5인 곳이
     * 다 있습니다. 「3세 미만」을 박으면 under-5 구역을 본 등록자가
     * "여긴 3세 미만은 아닌데"에서 멈추고, 시설 전체가 어린이용인 곳은
     * 어느 선택지에도 안 들어갑니다.
     *
     * 「자리가 따로 있음」은 결과를 말하므로 셋 다 담습니다.
     * 나이 경계는 적합 연령이 받고, 구체적인 숫자는 산문이 말합니다.
     */
    importance: 'primary',
  },
  {
    key: 'waterPlay',
    label: '물놀이',
    type: 'boolean',
    categorySlugs: ['park'],
    // order는 그리는 차례, importance는 폼에서 접느냐 마느냐입니다. 둘은
    // 별개라, 무게를 올리려고 순서를 당기지 않습니다. 2로 당기면 공통
    // 속성인 기저귀 갈이대와 같은 값이 되어 둘의 앞뒤가 배열 순서에
    // 암묵적으로 기대게 됩니다.
    order: 5,
    isActive: true,
    showInFilter: true,
    groupSlug: 'play',
    importance: 'primary',
    booleanDisplay: {
      true: { text: '있음', tone: 'positive', filterChip: '물놀이' },
      // 없다고 안 갈 이유는 아닙니다. 있으면 반가운 정보입니다.
      false: { text: '없음', tone: 'neutral' },
    },
  },
  /*
   * 앉을 자리가 있으면 도시락을 싸 가고, 없으면 사 먹거나 일찍 돌아옵니다.
   * 반나절을 어떻게 보낼지가 이 한 줄에서 갈립니다.
   */
  {
    key: 'picnicTable',
    label: '피크닉 테이블',
    type: 'boolean',
    categorySlugs: ['park'],
    order: 6,
    isActive: true,
    showInFilter: true,
    groupSlug: 'care',
    importance: 'secondary',
    booleanDisplay: {
      true: { text: '있음', tone: 'positive' },
      false: { text: '없음', tone: 'neutral' },
    },
  },
  /*
   * 물병을 채울 수 있으면 짐이 줄고, 여름에는 오래 머물 수 있느냐가
   * 여기서 갈립니다. 유모차에 실을 것이 하나 줄어드는 일이기도 합니다.
   */
  {
    key: 'waterFountain',
    label: '음수대',
    type: 'boolean',
    categorySlugs: ['park'],
    order: 7,
    isActive: true,
    showInFilter: true,
    groupSlug: 'care',
    importance: 'secondary',
    booleanDisplay: {
      true: { text: '있음', tone: 'positive' },
      false: { text: '없음', tone: 'neutral' },
    },
  },
  // 클래스는 원래 시끄러운 곳이라 물을 필요가 없습니다.
  {
    key: 'noiseTolerance',
    label: '아이가 떠들어도 괜찮은 정도',
    type: 'select',
    options: [
      { value: 'relaxed', label: '전혀 눈치 안 보임', shortLabel: '눈치 안 보임', tone: 'positive' },
      { value: 'moderate', label: '보통', shortLabel: '보통', tone: 'caution' },
      { value: 'quiet', label: '조용히 해야 함', shortLabel: '조용히', tone: 'negative' },
    ],
    // 도서관에 이 질문이 특히 유용합니다. 어린이 층은 떠들어도 되는 곳이고
    // 열람실은 아닌데, 같은 건물 안에 둘 다 있는 곳이 많습니다.
    categorySlugs: ['restaurant', 'cafe', 'museum', 'library'],
    order: 6,
    isActive: true,
    showInFilter: true,
    groupSlug: 'plan',
    importance: 'secondary',
  },
  {
    key: 'durationMinutes',
    // 단위를 라벨에서 뺍니다. 단위는 값을 그릴 때 붙는 것이지 이름의 일부가 아닙니다.
    label: '머무는 시간',
    type: 'number',
    categorySlugs: ['museum', 'class'],
    order: 7,
    isActive: true,
    showInFilter: false,
    groupSlug: 'plan',
    importance: 'secondary',
    // 5분은 들렀다 나온 것이고 600분(10시간)이면 하루를 다 쓴 것입니다.
    // 그 밖은 분과 시간을 헷갈려 적은 값일 가능성이 높습니다.
    numberFormat: {
      storedUnit: 'minute',
      style: 'duration',
      approximate: true,
      min: 5,
      max: 600,
    },
  },
  /*
   * 라임타임(노래·율동 시간)은 도서관에 가는 이유 자체가 되기도 합니다.
   * 무료이고, 또래를 만나고, 30분이 그냥 갑니다.
   *
   * 요일과 시간을 구조로 쪼개지 않고 자유 텍스트로 둡니다. 쪼개면 폼이
   * 무거워지는데(요일 여러 개, 시간, 연령대, 학기 중만 하는 곳도 있음)
   * 정작 이 값은 반년이면 바뀝니다. 무거운 구조를 만들어놓고 낡은 값을
   * 담는 것보다, 가볍게 적고 언제 확인됐는지를 보여주는 편이 정직합니다.
   */
  {
    key: 'rhymeTime',
    label: '라임타임',
    type: 'text',
    categorySlugs: ['library'],
    order: 5,
    isActive: true,
    // 자유 텍스트라 값이 제각각이어서 필터로 묶이지 않습니다.
    showInFilter: false,
    groupSlug: 'play',
    /*
     * 필터에는 안 올리지만 무게는 primary입니다. 둘은 별개입니다 —
     * 이건 도서관에 갈지 정하는 세 가지 중 하나라 등록 폼에서 접히면
     * 안 됩니다. 접어두면 아무도 안 적고, 안 적히면 아무도 안 봅니다.
     */
    importance: 'primary',
    // "매주 화요일 10:30, 0~2세" 같은 문장이 들어옵니다. 자기 줄을 줍니다.
    displaySpan: 'full',
  },
  {
    key: 'freeAdmission',
    // "무료 입장 / 없음"은 말이 아닙니다. 이름은 항목, 값은 답이어야 합니다.
    label: '입장료',
    type: 'boolean',
    /*
     * 실내놀이터에도 묻습니다. 여긴 거의 늘 유료라 「유료」쪽 정보량이
     * 적지만, 드물게 뜨는 「무료」가 그만큼 눈에 띕니다.
     *
     * 얼마인지는 묻지 않습니다. 같은 시설이 나이·시간대·요일·자치구 주민
     * 여부로 네 구간에 다 걸쳐서, 등록자가 지난 토요일에 낸 돈을 적으면
     * 평일에 돌쟁이를 데려가는 사람에게 틀린 값이 됩니다. 정확한 표는
     * 공식 페이지 링크가 맡습니다 -- placeLink.ts가 클래스·도서관에 대해
     * 이미 정해둔 규칙과 같습니다.
     */
    categorySlugs: ['museum', 'indoorplay'],
    order: 8,
    isActive: true,
    showInFilter: true,
    groupSlug: 'plan',
    importance: 'primary',
    booleanDisplay: {
      true: { text: '무료', tone: 'positive' },
      false: { text: '유료', tone: 'neutral' },
    },
  },
  {
    key: 'bookingRequired',
    label: '예약',
    type: 'boolean',
    categorySlugs: ['class'],
    order: 9,
    isActive: true,
    showInFilter: true,
    groupSlug: 'plan',
    // 예약 없이 갔다가 못 들어가면 아이를 데리고 헛걸음한 것이 됩니다.
    importance: 'primary',
    booleanDisplay: {
      true: { text: '필수', tone: 'caution' },
      false: { text: '필요 없음', tone: 'positive' },
    },
  },
];
