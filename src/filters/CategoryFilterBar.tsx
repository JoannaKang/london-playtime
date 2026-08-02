import type { CSSProperties } from 'react';
import type { Category } from '../shared/taxonomy';
import { CategoryIcon } from './CategoryIcon';
import './CategoryFilterBar.css';

export interface CategoryFilterBarProps {
  categories: Category[];
  /** 빈 배열이면 전체 표시입니다. "아무것도 안 보여주기"라는 상태는 두지 않습니다. */
  selected: string[];
  onChange: (slugs: string[]) => void;
}

/**
 * 카테고리 필터 칩.
 *
 * 목록은 넘겨받은 그대로 그립니다. 카테고리가 4개든 10개든 코드는 같습니다.
 * 줄바꿈 대신 가로 스크롤을 쓰는 이유도 이것입니다. 칩이 늘어나면
 * 두 줄이 되어 지도를 잡아먹는데, 지도를 잃는 게 더 큰 손해입니다.
 */
export function CategoryFilterBar({ categories, selected, onChange }: CategoryFilterBarProps) {
  if (categories.length === 0) return null;

  const toggle = (slug: string) => {
    // 마지막 하나를 해제하면 자동으로 빈 배열이 되어 전체 표시로 돌아갑니다.
    onChange(selected.includes(slug) ? selected.filter((s) => s !== slug) : [...selected, slug]);
  };

  return (
    <nav className="category-filter" aria-label="카테고리 필터">
      <ul className="category-filter__list">
        <li>
          <button
            type="button"
            className="category-filter__chip category-filter__chip--all"
            aria-pressed={selected.length === 0}
            onClick={() => onChange([])}
          >
            전체
          </button>
        </li>
        {categories.map((category) => (
          <li key={category.slug}>
            <button
              type="button"
              className="category-filter__chip"
              // 색 정의는 CSS에만 두고, 여기서는 어떤 토큰을 쓸지만 가리킵니다.
              style={chipColor(category)}
              aria-pressed={selected.includes(category.slug)}
              onClick={() => toggle(category.slug)}
            >
              <CategoryIcon iconKey={category.iconKey} />
              {category.label}
            </button>
          </li>
        ))}
      </ul>
    </nav>
  );
}

function chipColor(category: Category): CSSProperties {
  // 정의되지 않은 토큰이면 기본 카테고리 색으로 떨어집니다.
  const token = category.colorToken;

  return {
    '--chip-tint': `var(--${token}-tint, var(--category-default-tint))`,
    '--chip-ink': `var(--${token}-ink, var(--category-default-ink))`,
  } as CSSProperties;
}
