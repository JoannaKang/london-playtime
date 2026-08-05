import type { AttributeValue } from './attributeValue';
import type { Coordinates } from './place';
import type { PlaceDraft } from './placeDraft';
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
export type DraftField = 'location' | 'name' | 'address' | 'categorySlug' | 'summary';

/** 검증을 통과한 초안. 저장은 이 값으로 하세요. */
export interface ValidatedDraft {
  location: Coordinates;
  name: string;
  address: string;
  categorySlug: string;
  summary: string;
  attributes: Record<string, AttributeValue>;
}

export interface DraftValidationResult {
  /** 입력 칸 옆에 그대로 붙일 수 있도록 필드별로 나눠 돌려줍니다. */
  fieldErrors: Partial<Record<DraftField, string>>;
  attributeErrors: string[];
  /** 오류가 하나도 없을 때만 채워집니다. */
  value: ValidatedDraft | null;
}

export function validateDraft(
  draft: PlaceDraft,
  categories: Category[],
  definitions: AttributeDefinition[],
): DraftValidationResult {
  const fieldErrors: Partial<Record<DraftField, string>> = {};
  const name = draft.name.trim();
  const address = draft.address.trim();
  const summary = draft.summary.trim();

  // "위치를 먼저 정해주세요"라고만 하면, 화면에 흐린 핀이 이미 보이는 사람은
  // 무엇을 더 해야 하는지 모릅니다. 지도를 조금만 움직이면 정해진다는 사실을
  // 알 방법이 없습니다.
  if (!draft.location) fieldErrors.location = '지도를 움직여 핀을 장소에 맞춰주세요.';
  else if (!isInsideServiceArea(draft.location))
    fieldErrors.location = `런던에서 ${SERVICE_RADIUS_KM}km 안의 장소만 등록할 수 있어요.`;

  if (!name) fieldErrors.name = '장소 이름이 필요해요.';
  else if (name.length > MAX_NAME) fieldErrors.name = `이름이 너무 길어요. ${MAX_NAME}자까지 돼요.`;

  if (!address) fieldErrors.address = '주소나 우편번호를 적어주세요. E8 4QJ처럼 우편번호만 적어도 돼요.';
  else if (address.length > MAX_ADDRESS)
    fieldErrors.address = `주소가 너무 길어요. ${MAX_ADDRESS}자까지 돼요.`;

  // 비활성 카테고리는 고를 수 없습니다. 운영자가 내린 분류로 새 장소가
  // 들어오면 지도에 뜨자마자 필터에서 사라집니다.
  const category = categories.find((item) => item.slug === draft.categorySlug && item.isActive);
  if (!category) fieldErrors.categorySlug = '어떤 곳인지 하나만 골라주세요.';

  // 규칙은 방문 후기와 함께 씁니다. 문구만 이 자리의 것입니다 --
  // 사용자는 자기가 지금 쓰고 있는 것의 이름으로 들어야 합니다.
  const problem = checkProse(summary);
  if (problem === 'empty')
    fieldErrors.summary = '왜 좋았는지 한 줄만 남겨주세요. 이게 이 지도의 전부예요.';
  else if (problem === 'short')
    fieldErrors.summary = '조금만 더 적어주세요. 다른 부모가 갈지 말지 정하는 근거가 돼요.';
  else if (problem === 'long') fieldErrors.summary = `너무 길어요. ${MAX_PROSE}자까지 돼요.`;
  else if (problem === 'link') fieldErrors.summary = '추천 이유에는 링크를 넣을 수 없어요.';

  // 카테고리를 모르면 어떤 속성이 허용되는지도 모릅니다.
  // 이때 속성을 검사하면 전부 "이 카테고리에 쓸 수 없다"가 되어,
  // 정작 고쳐야 할 카테고리 오류가 오류 열 개에 파묻힙니다.
  const { values, errors } = category
    ? validateAttributes(draft.attributes, definitions, category.slug)
    : { values: {}, errors: [] };

  const ok = Object.keys(fieldErrors).length === 0 && errors.length === 0;

  return {
    fieldErrors,
    attributeErrors: errors,
    value:
      ok && draft.location
        ? { location: draft.location, name, address, categorySlug: draft.categorySlug, summary, attributes: values }
        : null,
  };
}
