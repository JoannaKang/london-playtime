import { useMemo } from 'react';
import { useAsyncResource, type AsyncStatus } from '../data/useAsyncResource';
import {
  INITIAL_ATTRIBUTE_GROUPS,
  INITIAL_ATTRIBUTES,
  INITIAL_CATEGORIES,
  type AttributeDefinition,
  type AttributeGroup,
  type Category,
} from '../shared/taxonomy';

export interface Taxonomy {
  categories: Category[];
  attributes: AttributeDefinition[];
  groups: AttributeGroup[];
}

export type TaxonomyFetcher = () => Promise<Taxonomy>;

/**
 * DB를 붙이기 전까지 쓰는 임시 공급원입니다.
 * 나중에 GET /api/taxonomy를 부르는 함수로 바꾸면 화면 코드는 그대로입니다.
 */
export const fetchSeedTaxonomy: TaxonomyFetcher = () =>
  Promise.resolve({
    categories: INITIAL_CATEGORIES,
    attributes: INITIAL_ATTRIBUTES,
    groups: INITIAL_ATTRIBUTE_GROUPS,
  });

export interface TaxonomyState {
  status: AsyncStatus;
  /** 활성 카테고리만, 화면에 그릴 순서대로 정렬해 돌려줍니다. */
  categories: Category[];
  /** 속성은 거르지 않고 그대로 넘깁니다. 카테고리별 선별은 attributesForCategory가 합니다. */
  attributes: AttributeDefinition[];
  /** 활성 묶음만, 화면에 그릴 순서대로 정렬해 돌려줍니다. */
  groups: AttributeGroup[];
  retry: () => void;
}

// 매 렌더 새 배열을 만들면 이 값을 의존성으로 쓰는 쪽이 계속 다시 실행됩니다.
const NO_CATEGORIES: Category[] = [];
const NO_ATTRIBUTES: AttributeDefinition[] = [];
const NO_GROUPS: AttributeGroup[] = [];

export function useTaxonomy(fetchTaxonomy: TaxonomyFetcher = fetchSeedTaxonomy): TaxonomyState {
  const { status, data, retry } = useAsyncResource(fetchTaxonomy);

  const categories = useMemo(() => {
    if (!data) return NO_CATEGORIES;
    return data.categories.filter((category) => category.isActive).sort((a, b) => a.order - b.order);
  }, [data]);

  const groups = useMemo(() => {
    if (!data) return NO_GROUPS;
    return data.groups.filter((group) => group.isActive).sort((a, b) => a.order - b.order);
  }, [data]);

  return { status, categories, attributes: data?.attributes ?? NO_ATTRIBUTES, groups, retry };
}
