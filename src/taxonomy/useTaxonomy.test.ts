import { renderHook, waitFor } from '@testing-library/react';
import type { Category } from '../shared/taxonomy';
import { INITIAL_CATEGORIES } from '../shared/taxonomy';
import { useTaxonomy, type Taxonomy } from './useTaxonomy';

const category = (slug: string, order: number, isActive = true): Category => ({
  slug,
  label: slug,
  iconKey: 'default',
  colorToken: 'default',
  order,
  isActive,
});

const supply = (taxonomy: Partial<Taxonomy>) => () =>
  Promise.resolve<Taxonomy>({ categories: [], attributes: [], groups: [], ...taxonomy });

describe('useTaxonomy', () => {
  it('불러오기 전에는 빈 목록이다', () => {
    const { result } = renderHook(() => useTaxonomy(() => new Promise(() => {})));

    expect(result.current.status).toBe('loading');
    expect(result.current.categories).toEqual([]);
  });

  it('기본값으로 시드 분류를 준다', async () => {
    const { result } = renderHook(() => useTaxonomy());

    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(result.current.categories).toHaveLength(INITIAL_CATEGORIES.length);
  });

  it('비활성 카테고리는 걸러낸다', async () => {
    const fetch = supply({ categories: [category('cafe', 1), category('retired', 2, false)] });
    const { result } = renderHook(() => useTaxonomy(fetch));

    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(result.current.categories.map((c) => c.slug)).toEqual(['cafe']);
  });

  it('order 순으로 정렬해 준다', async () => {
    const fetch = supply({ categories: [category('c', 3), category('a', 1), category('b', 2)] });
    const { result } = renderHook(() => useTaxonomy(fetch));

    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(result.current.categories.map((c) => c.slug)).toEqual(['a', 'b', 'c']);
  });

  it('속성은 거르지 않고 그대로 넘긴다', async () => {
    // 카테고리별로 어떤 속성을 쓸지는 attributesForCategory가 판단합니다.
    // 여기서 미리 걸러내면 판단이 두 곳으로 흩어집니다.
    const attributes = [
      { key: 'a', label: 'A', type: 'boolean' as const, categorySlugs: [], order: 1, isActive: false, showInFilter: true },
    ];
    const { result } = renderHook(() => useTaxonomy(supply({ attributes })));

    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(result.current.attributes).toHaveLength(1);
  });

  it('실패하면 빈 목록을 유지해 화면이 깨지지 않는다', async () => {
    const { result } = renderHook(() => useTaxonomy(() => Promise.reject(new Error('연결 실패'))));

    await waitFor(() => expect(result.current.status).toBe('error'));
    expect(result.current.categories).toEqual([]);
    expect(result.current.attributes).toEqual([]);
    expect(result.current.groups).toEqual([]);
  });

  it('같은 데이터면 배열 참조를 유지한다', async () => {
    const { result, rerender } = renderHook(() => useTaxonomy());
    await waitFor(() => expect(result.current.status).toBe('ready'));

    const before = result.current.categories;
    rerender();

    // 렌더마다 새 배열을 만들면 이걸 의존성으로 쓰는 쪽이 계속 다시 실행됩니다.
    expect(result.current.categories).toBe(before);
  });
});
