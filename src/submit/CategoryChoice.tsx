import type { CSSProperties } from 'react';
import { CategoryIcon } from '../filters/CategoryIcon';
import type { Category } from '../shared/taxonomy';
import { useRadioKeys } from './useRadioKeys';
import './CategoryChoice.css';

/**
 * 카테고리를 하나 고르는 칸.
 *
 * 필터 바와 생김새를 닮게 했지만 따로 만들었습니다. 필터는 여러 개를 고르고
 * "전체"라는 칩이 있으며 아무것도 안 고른 상태가 곧 전체입니다. 여기는 하나만
 * 고르고 "전체"가 없으며 아무것도 안 고른 상태가 실제로 존재합니다.
 * 겉모습이 같다고 합치면 그 안에 조건문이 쌓이고, 한쪽을 고칠 때마다
 * 다른 쪽이 깨집니다.
 *
 * 고른 카테고리가 뒤이어 무엇을 물을지까지 정합니다. 그래서 이 칸은
 * 그냥 분류가 아니라 폼의 갈림길입니다.
 */

export interface CategoryChoiceProps {
  categories: Category[];
  /** 아직 고르지 않았으면 빈 문자열입니다. */
  value: string;
  onChange: (slug: string) => void;
  /** 있으면 칸 아래에 붙고 스크린 리더가 함께 읽습니다. */
  error?: string;
}

export function CategoryChoice({ categories, value, onChange, error }: CategoryChoiceProps) {
  const { ref, onKeyDown } = useRadioKeys((index) => onChange(categories[index].slug));

  // 정의를 아직 못 받아왔습니다. 빈 제목만 남기면 무언가 잘못된 것처럼 보입니다.
  if (categories.length === 0) return null;

  return (
    <div className="category-choice">
      <span className="category-choice__label" id="category-choice-label">
        어떤 곳인가요
      </span>
      <div
        ref={ref}
        className="category-choice__options"
        role="radiogroup"
        aria-labelledby="category-choice-label"
        aria-describedby={error ? 'category-choice-error' : undefined}
        aria-invalid={error ? true : undefined}
        onKeyDown={onKeyDown}
      >
        {categories.map((category) => {
          const checked = category.slug === value;

          return (
            <button
              key={category.slug}
              type="button"
              role="radio"
              aria-checked={checked}
              // 아직 아무것도 안 골랐으면 첫 칩이 Tab을 받습니다. 전부 -1이면
              // 이 묶음에 키보드로 들어갈 길이 없어집니다.
              tabIndex={checked || (!value && category === categories[0]) ? 0 : -1}
              className="category-choice__chip"
              style={chipColor(category)}
              onClick={() => onChange(category.slug)}
            >
              <CategoryIcon iconKey={category.iconKey} />
              {category.label}
            </button>
          );
        })}
      </div>
      {error && (
        <p className="category-choice__error" id="category-choice-error">
          {error}
        </p>
      )}
    </div>
  );
}

function chipColor(category: Category): CSSProperties {
  // 정의되지 않은 토큰이면 기본 카테고리 색으로 떨어집니다.
  return {
    '--chip-tint': `var(--${category.colorToken}-tint, var(--category-default-tint))`,
    '--chip-ink': `var(--${category.colorToken}-ink, var(--category-default-ink))`,
  } as CSSProperties;
}
