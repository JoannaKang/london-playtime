import type { AttributeValue } from './attributeValue';
import type { Coordinates } from './place';
import type { PlaceDraft } from './placeDraft';
import { checkLink, withScheme, MAX_LINK } from './placeLink.js';
import { checkProse, MAX_PROSE } from './proseText.js';
import { isInsideServiceArea, SERVICE_RADIUS_KM } from './serviceArea.js';
import type { AttributeDefinition, Category } from './taxonomy';
import { validateAttributes } from './validateAttributes.js';

/**
 * 제출 초안의 고정 코어를 검증합니다. 속성은 validateAttributes에 맡깁니다.
 *
 * 이 파일은 화면과 서버가 함께 씁니다. 같은 검사를 두 벌로 짜면 언젠가
 * 어긋나고, 그때 화면은 통과시켰는데 서버가 거절하는 상태가 됩니다.
 * 익명 제출은 적대적 입력이라 서버가 반드시 다시 검사해야 하는데,
 * "다시" 검사하려면 같은 것이어야 합니다.
 */

const MAX_NAME = 120;
const MAX_ADDRESS = 200;

/**
 * 어느 장소에나 있어야 하는 네 값.
 *
 * 초안에서 이 넷만 따로 뗀 이유는 **고치는 길이 등록하는 길과 다르기**
 * 때문입니다. 관리자가 승인 화면에서 오타를 고칠 때는 카테고리도 링크도
 * 속성도 건드리지 않습니다. 그렇다고 검사를 새로 짜면 폼이 거절하는 이름을
 * 승인 화면이 통과시키는 날이 오고, 그 어긋남은 아무도 못 봅니다.
 */
export type CoreField = 'location' | 'name' | 'address' | 'summary';
export type DraftField = CoreField | 'categorySlug' | 'link';

/** 검증을 통과한 초안. 저장은 이 값으로 하세요. */
export interface ValidatedDraft {
  location: Coordinates;
  name: string;
  address: string;
  categorySlug: string;
  summary: string;
  /**
   * 검증을 통과한 링크 주소. 안 적었으면 빈 문자열입니다.
   *
   * 배열이 아니라 문자열인 이유는 이 타입이 **전선 위를 지나가는 모양**이기
   * 때문입니다. 서버는 받은 것을 다시 검증하는데, 그러려면 서버가 읽는
   * 이름과 화면이 보내는 이름이 같아야 합니다.
   *
   * 한 번 어긋난 적이 있습니다. 여기가 links 배열이고 서버는 link 문자열을
   * 찾아서, 새 장소에 적은 링크가 조용히 사라졌습니다. 오류도 안 났습니다 --
   * 서버는 "안 적었나 보다"로 읽었으니까요.
   *
   * 저장할 배열 모양은 넣는 쪽이 만듭니다.
   */
  link: string;
  attributes: Record<string, AttributeValue>;
}

export interface DraftValidationResult {
  /** 입력 칸 옆에 그대로 붙일 수 있도록 필드별로 나눠 돌려줍니다. */
  fieldErrors: Partial<Record<DraftField, string>>;
  /** 이름까지 담은 문장. 칸이 안 보이는 자리(서버 응답)에서 씁니다. */
  attributeErrors: string[];
  /** 속성 키별 사유. 폼이 그 칸 옆에 붙입니다. */
  attributeFieldErrors: Record<string, string>;
  /** 오류가 하나도 없을 때만 채워집니다. */
  value: ValidatedDraft | null;
}

/** validateCore가 받는 모양. 전부 "작성 중"이라 느슨합니다. */
export interface CoreInput {
  location: Coordinates | null;
  name: string;
  address: string;
  summary: string;
}

/** 검증을 통과한 코어. */
export type ValidatedCore = Omit<ValidatedDraft, 'categorySlug' | 'link' | 'attributes'>;

export interface CoreValidationResult {
  fieldErrors: Partial<Record<CoreField, string>>;
  /** 오류가 하나도 없을 때만 채워집니다. */
  value: ValidatedCore | null;
}

/**
 * 이름·주소·좌표·추천 이유를 검사합니다.
 *
 * 문구가 등록 폼 말투인 것은 의도입니다. 관리자도 같은 문장을 읽습니다 --
 * 두 벌로 두면 어느 쪽이 진짜 규칙인지가 문구마다 달라집니다.
 */
export function validateCore(input: CoreInput): CoreValidationResult {
  const fieldErrors: Partial<Record<CoreField, string>> = {};
  const name = input.name.trim();
  const address = input.address.trim();
  const summary = input.summary.trim();

  // "위치를 먼저 정해주세요"라고만 하면, 화면에 흐린 핀이 이미 보이는 사람은
  // 무엇을 더 해야 하는지 모릅니다. 지도를 조금만 움직이면 정해진다는 사실을
  // 알 방법이 없습니다.
  if (!input.location) fieldErrors.location = '지도를 움직여 핀을 장소에 맞춰주세요.';
  else if (!isInsideServiceArea(input.location))
    fieldErrors.location = `런던에서 ${SERVICE_RADIUS_KM}km 안의 장소만 등록할 수 있어요.`;

  if (!name) fieldErrors.name = '장소 이름이 필요해요.';
  else if (name.length > MAX_NAME) fieldErrors.name = `이름이 너무 길어요. ${MAX_NAME}자까지 돼요.`;

  if (!address) fieldErrors.address = '주소나 우편번호를 적어주세요. E8 4QJ처럼 우편번호만 적어도 돼요.';
  else if (address.length > MAX_ADDRESS)
    fieldErrors.address = `주소가 너무 길어요. ${MAX_ADDRESS}자까지 돼요.`;

  // 규칙은 방문 후기와 함께 씁니다. 문구만 이 자리의 것입니다 --
  // 사용자는 자기가 지금 쓰고 있는 것의 이름으로 들어야 합니다.
  const problem = checkProse(summary);
  if (problem === 'empty')
    fieldErrors.summary = '왜 좋았는지 한 줄만 남겨주세요. 이게 이 지도의 전부예요.';
  else if (problem === 'short')
    fieldErrors.summary = '조금만 더 적어주세요. 다른 부모가 갈지 말지 정하는 근거가 돼요.';
  else if (problem === 'long') fieldErrors.summary = `너무 길어요. ${MAX_PROSE}자까지 돼요.`;
  // 갈 곳을 함께 알려줍니다. 예전에는 막기만 해서, 릴스를 보고 온 사람은
  // 여기서 막다른 길에 부딪혔습니다. 폼 어디에도 대신 넣을 칸이 없었고
  // 오류도 그 사실을 말해주지 않아, 정보가 통째로 사라졌습니다.
  else if (problem === 'link')
    fieldErrors.summary = '링크는 아래 「링크」 칸에 넣어주세요. 추천 이유에는 넣을 수 없어요.';

  const ok = Object.keys(fieldErrors).length === 0;

  return {
    fieldErrors,
    value: ok && input.location ? { location: input.location, name, address, summary } : null,
  };
}

export function validateDraft(
  draft: PlaceDraft,
  categories: Category[],
  definitions: AttributeDefinition[],
): DraftValidationResult {
  const core = validateCore(draft);
  const fieldErrors: Partial<Record<DraftField, string>> = { ...core.fieldErrors };
  const link = draft.link.trim();

  // 비활성 카테고리는 고를 수 없습니다. 운영자가 내린 분류로 새 장소가
  // 들어오면 지도에 뜨자마자 필터에서 사라집니다.
  const category = categories.find((item) => item.slug === draft.categorySlug && item.isActive);
  if (!category) fieldErrors.categorySlug = '어떤 곳인지 하나만 골라주세요.';

  /*
   * 링크는 선택입니다. 비어 있으면 아무것도 묻지 않습니다.
   *
   * 적었는데 모양이 틀렸을 때만 말합니다. 안 적은 것과 잘못 적은 것을
   * 같이 다루면, 대다수인 "안 적은 사람"이 오류를 보게 됩니다.
   */
  /*
   * 스킴을 채워서 봅니다.
   *
   * 사람들은 `whatmothermade.co.uk`처럼 도메인만 붙여넣습니다. 주소창도
   * 메신저도 그렇게 받아주니 실수가 아니라 기본값에 가깝습니다. 저장할 때
   * readLink가 어차피 같은 방식으로 채우므로, 여기서만 엄격하면 저장할 수
   * 있는 값을 폼이 거절하는 꼴이 됩니다.
   *
   * 위험한 스킴은 그대로 걸립니다. withScheme은 스킴이 있는 값에 손대지
   * 않아서 `javascript:`는 여기까지 그 모양으로 옵니다.
   */
  const linkProblem = link === '' ? null : checkLink(withScheme(link));
  if (linkProblem === 'long') fieldErrors.link = `주소가 너무 길어요. ${MAX_LINK}자까지 돼요.`;
  else if (linkProblem)
    fieldErrors.link = 'https:// 로 시작하는 주소를 넣어주세요. 인스타 릴스나 홈페이지요.';

  // 카테고리를 모르면 어떤 속성이 허용되는지도 모릅니다.
  // 이때 속성을 검사하면 전부 "이 카테고리에 쓸 수 없다"가 되어,
  // 정작 고쳐야 할 카테고리 오류가 오류 열 개에 파묻힙니다.
  const {
    values,
    errors,
    fieldErrors: attributeFieldErrors,
  } = category
    ? validateAttributes(draft.attributes, definitions, category.slug)
    : { values: {}, errors: [], fieldErrors: {} };

  const ok = Object.keys(fieldErrors).length === 0 && errors.length === 0;

  return {
    fieldErrors,
    attributeErrors: errors,
    attributeFieldErrors,
    value:
      ok && core.value
        ? { ...core.value, categorySlug: draft.categorySlug, link, attributes: values }
        : null,
  };
}
