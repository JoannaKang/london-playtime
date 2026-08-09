import type { AttributeDefinition } from './taxonomy';

/**
 * 카테고리에 해당하는 속성만 골라 화면에 그릴 순서대로 돌려줍니다.
 *
 * 제출 폼과 필터 UI는 이 함수의 결과만 보고 그립니다.
 * 화면 코드가 'restaurant' 같은 카테고리 값을 직접 알 필요가 없어야,
 * 나중에 카테고리를 추가해도 화면을 고치지 않습니다.
 */

export interface AttributeScopeOptions {
  /** true면 필터로 쓰기로 한 속성만 돌려줍니다. */
  filterableOnly?: boolean;
}

export function attributesForCategory(
  definitions: AttributeDefinition[],
  categorySlug: string,
  options: AttributeScopeOptions = {},
): AttributeDefinition[] {
  return definitions
    .filter((definition) => definition.isActive)
    .filter((definition) => appliesTo(definition, categorySlug))
    .filter((definition) => !options.filterableOnly || definition.showInFilter)
    .sort((a, b) => a.order - b.order);
}

/**
 * 이 카테고리에서 답할 수 있는 것만 남깁니다.
 *
 * ---- 왜 필요한가 ----
 *
 * 폼은 분류를 바꿔도 앞 분류에서 답한 값을 그대로 들고 있었습니다. 화면은
 * 새 분류의 칸만 그리니 그 값은 어디에도 안 보이는데, 검증은 그것을 봅니다.
 * 카페에서 「유모차 반입」을 고르고 공원으로 바꾸면 보내기가 막히고,
 * 막은 이유로 지목된 칸이 어느 단계에도 없습니다.
 *
 * 초안이 저장소에 남아서 폼을 닫았다 열어도 같은 자리이고, 초안을 비우는
 * 버튼은 완료 화면에만 있는데 못 보내니 거기에 갈 수가 없습니다. 다시 앞
 * 분류로 돌아가 그 칸을 「모름」으로 되돌리는 것이 유일한 탈출인데, 그걸
 * 알아낼 방법이 화면에 없습니다.
 *
 * ---- 왜 묻지 않고 버리나 ----
 *
 * 사용자가 적은 값이 틀린 것이 아니라 **우리가 만든 상태**입니다. 물어봐야
 * 할 것은 사용자가 고칠 수 있는 것뿐입니다. 그리고 이건 새 규칙이 아닙니다 --
 * validateAttributes는 isActive가 꺼진 속성을 이미 조용히 버리고 있습니다.
 * 같은 규칙을 나머지 두 갈래(다른 분류의 속성·정의에 없는 키)에 마저
 * 적용하는 것뿐입니다.
 *
 * 정의에 없는 키도 함께 떨어집니다. 속성 이름을 바꾸거나 지우고 배포하면
 * 그 키를 든 초안이 전부 같은 막다른 길이 되는데, 그쪽 문도 이걸로 닫힙니다.
 *
 * 버릴 것이 없으면 받은 객체를 그대로 돌려줍니다. 새 객체를 만들면 값이
 * 안 바뀌었는데도 이걸 의존성으로 보는 쪽이 계속 다시 돕니다.
 */
export function keepUsableAttributes<T>(
  values: Record<string, T>,
  definitions: AttributeDefinition[],
  categorySlug: string,
): Record<string, T> {
  const usable = new Set(
    attributesForCategory(definitions, categorySlug).map((definition) => definition.key),
  );
  const entries = Object.entries(values).filter(([key]) => usable.has(key));

  return entries.length === Object.keys(values).length ? values : Object.fromEntries(entries);
}

/** categorySlugs가 비어 있으면 모든 카테고리에 적용되는 공통 속성입니다. */
function appliesTo(definition: AttributeDefinition, categorySlug: string): boolean {
  return definition.categorySlugs.length === 0 || definition.categorySlugs.includes(categorySlug);
}
