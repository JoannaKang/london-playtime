import { attributesForCategory } from '../shared/attributesForCategory';
import type { AttributeDefinition } from '../shared/taxonomy';

/**
 * 고른 카테고리에서 그릴 속성 칩.
 *
 * 정의에 `filterChip` 문구가 적힌 값만 칩이 됩니다. 어떤 속성을 칩으로
 * 올릴지는 여기가 아니라 정의가 정합니다 -- 화면 코드에 속성 이름이 박히면
 * 칩 하나 늘리는 데 배포가 필요해집니다.
 */
export interface FilterChip {
  /** 필터 상태의 식별자. `속성key:값` 꼴입니다. */
  id: string;
  attributeKey: string;
  /** 예/아니오면 true·false, 선택지면 그 value. */
  value: string | boolean;
  label: string;
}

/**
 * 고른 카테고리 **전부**에 걸린 속성의 칩만 돌려줍니다.
 *
 * ---- 왜 교집합인가 ----
 *
 * 카테고리는 여러 개를 동시에 켤 수 있습니다. 합집합으로 그리면 카페와
 * 뮤지엄을 켜둔 채 「단체모임 가능」을 누르는 순간 **뮤지엄 핀이 통째로
 * 사라집니다** -- 뮤지엄에는 그 속성 자체가 없으니 어느 곳도 값을 가질 수
 * 없어서입니다. 사용자는 그걸 「뮤지엄에는 그런 곳이 없구나」로 읽는데,
 * 실제로는 묻지도 않은 질문입니다. 화면에 원인이 아예 없어서 되돌릴
 * 방법도 없습니다.
 *
 * 교집합이면 그 일이 안 생기고, 겹치는 것이 없는 조합(카페+공원)에서는
 * 줄이 저절로 사라집니다.
 *
 * ---- 「전체」에서는 빈 배열입니다 ----
 *
 * 첫 화면이 「전체」입니다. 아무것도 안 고른 사람에게까지 띠를 두껍게 하면
 * 지도를 가장 많이 잃는 순간에 가장 많이 가리게 됩니다. 줄이 나타나는 것
 * 자체가 「지금 좁혀져 있다」는 신호이기도 합니다.
 */
export function filterChipsForCategories(
  definitions: AttributeDefinition[],
  categorySlugs: string[],
): FilterChip[] {
  if (categorySlugs.length === 0) return [];

  const perCategory = categorySlugs.map(
    (slug) =>
      new Map(
        attributesForCategory(definitions, slug, { filterableOnly: true }).map((definition) => [
          definition.key,
          definition,
        ]),
      ),
  );
  const [first, ...rest] = perCategory;
  const shared = [...first.values()].filter((definition) =>
    rest.every((others) => others.has(definition.key)),
  );

  return shared.flatMap(chipsOf);
}

/**
 * 한 속성이 내놓는 칩.
 *
 * 예/아니오는 true·false 양쪽에서 나올 수 있습니다. 지금 쓰는 것은 true
 * 쪽뿐이지만, 「좋은 소식」이 false 쪽인 속성이 이미 있어서(`freeAdmission`의
 * 무료, `bookingRequired`의 필요 없음) 한쪽만 볼 이유가 없습니다.
 */
function chipsOf(definition: AttributeDefinition): FilterChip[] {
  const found: FilterChip[] = [];
  const add = (value: string | boolean, label?: string) => {
    if (label) {
      found.push({
        id: `${definition.key}:${String(value)}`,
        attributeKey: definition.key,
        value,
        label,
      });
    }
  };

  for (const option of definition.options ?? []) add(option.value, option.filterChip);
  add(true, definition.booleanDisplay?.true.filterChip);
  add(false, definition.booleanDisplay?.false.filterChip);

  return found;
}
