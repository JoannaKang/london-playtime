import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { AttributeValue } from './shared/attributeValue';
import { INITIAL_ATTRIBUTES, INITIAL_CATEGORIES, type AttributeDefinition } from './shared/taxonomy';
import { AttributeStep } from './submit/AttributeStep';
import './index.css';

/**
 * 아직 앱에 붙지 않은 조각을 눈으로 보기 위한 페이지입니다. npm run shot:preview.
 *
 * 여기서만 INITIAL_ATTRIBUTES를 직접 읽습니다. 화면 코드는 정의를 useTaxonomy로
 * 받아야 하지만, 이 페이지는 화면이 아니라 조각을 세워두는 받침대입니다.
 * 그리기만 하고 판단은 하지 않으므로 정의가 어디서 왔는지가 중요하지 않습니다.
 */

/** 아직 활성 정의가 없는 타입은 여기서 만들어 봅니다. */
const NOTE: AttributeDefinition = {
  key: 'parkingNote',
  label: '주차 안내',
  type: 'text',
  categorySlugs: [],
  order: 99,
  isActive: true,
  showInFilter: false,
};

/** 카테고리를 바꿔가며 무엇을 묻는지 보기 위한 받침대입니다. */
function Step({ categorySlug }: { categorySlug: string }) {
  const [values, setValues] = useState<Record<string, AttributeValue>>({});
  return (
    <AttributeStep
      definitions={[...INITIAL_ATTRIBUTES, NOTE]}
      categorySlug={categorySlug}
      values={values}
      onChange={setValues}
    />
  );
}

function Preview() {
  const [categorySlug, setCategorySlug] = useState('cafe');

  return (
    <div style={{ background: 'var(--surface)', minHeight: '100vh' }}>
      <div style={{ display: 'flex', gap: 8, padding: '12px 16px', flexWrap: 'wrap' }}>
        {INITIAL_CATEGORIES.map((category) => (
          <button
            key={category.slug}
            type="button"
            onClick={() => setCategorySlug(category.slug)}
            style={{
              minHeight: 36,
              padding: '0 12px',
              border: 0,
              borderRadius: 999,
              background:
                category.slug === categorySlug ? 'var(--text-primary)' : 'var(--surface-trough)',
              color: category.slug === categorySlug ? 'var(--text-on-fill)' : 'var(--text-primary)',
              font: 'inherit',
              fontSize: 13,
            }}
          >
            {category.label}
          </button>
        ))}
      </div>

      <Step key={categorySlug} categorySlug={categorySlug} />
    </div>
  );
}

const root = document.getElementById('root');
if (!root) throw new Error('#root를 찾지 못했습니다.');
createRoot(root).render(<Preview />);
