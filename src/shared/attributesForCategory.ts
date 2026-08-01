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

/** categorySlugs가 비어 있으면 모든 카테고리에 적용되는 공통 속성입니다. */
function appliesTo(definition: AttributeDefinition, categorySlug: string): boolean {
  return definition.categorySlugs.length === 0 || definition.categorySlugs.includes(categorySlug);
}
