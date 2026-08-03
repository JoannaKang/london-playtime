import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { AttributeValue } from './shared/attributeValue';
import { INITIAL_ATTRIBUTES, type AttributeDefinition } from './shared/taxonomy';
import { AttributeField } from './submit/AttributeField';
import './index.css';

/**
 * 아직 앱에 붙지 않은 조각을 눈으로 보기 위한 페이지입니다. npm run shot:preview.
 *
 * 여기서만 INITIAL_ATTRIBUTES를 직접 읽습니다. 화면 코드는 정의를 useTaxonomy로
 * 받아야 하지만, 이 페이지는 화면이 아니라 조각을 세워두는 받침대입니다.
 * 그리기만 하고 판단은 하지 않으므로 정의가 어디서 왔는지가 중요하지 않습니다.
 */

const def = (key: string) => {
  const definition = INITIAL_ATTRIBUTES.find((item) => item.key === key);
  if (!definition) throw new Error(`정의를 찾지 못했습니다: ${key}`);
  return definition;
};

/**
 * 실제 폼과 같은 길로 그립니다. AttributeField가 정의의 type을 보고 칸을 고르므로,
 * 여기서 칸을 직접 고르면 정작 그 판단이 맞는지는 확인하지 못합니다.
 */
function Field({ k, initial, as }: { k: string; initial?: AttributeValue; as?: AttributeDefinition }) {
  const [value, setValue] = useState<AttributeValue | undefined>(initial);
  return <AttributeField definition={as ?? def(k)} value={value} onChange={setValue} />;
}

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

function Preview() {
  return (
    <div style={{ padding: 16, display: 'grid', gap: 20, background: 'var(--surface)' }}>
      <Field k="changingTable" />
      <Field k="freeAdmission" initial={false} />
      <Field k="strollerIndoor" />
      <Field k="liftAccess" initial="stairsOnly" />
      <Field k="ageBands" initial={['baby', 'toddler']} />
      <Field k="durationMinutes" initial={90} />
      <Field k="durationMinutes" />
      <Field k="parkingNote" as={NOTE} initial="건물 뒤편에 두 자리 있어요" />
    </div>
  );
}

const root = document.getElementById('root');
if (!root) throw new Error('#root를 찾지 못했습니다.');
createRoot(root).render(<Preview />);
