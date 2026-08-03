import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { INITIAL_ATTRIBUTES } from './shared/taxonomy';
import { AttributeBooleanField } from './submit/AttributeBooleanField';
import { AttributeChoiceField } from './submit/AttributeChoiceField';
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

function Bool({ k, initial }: { k: string; initial?: boolean }) {
  const [value, setValue] = useState<boolean | undefined>(initial);
  return <AttributeBooleanField definition={def(k)} value={value} onChange={setValue} />;
}

function Choice({ k, initial }: { k: string; initial?: string | string[] }) {
  const [value, setValue] = useState<string | string[] | undefined>(initial);
  return <AttributeChoiceField definition={def(k)} value={value} onChange={setValue} />;
}

function Preview() {
  return (
    <div style={{ padding: 16, display: 'grid', gap: 20, background: 'var(--surface)' }}>
      <Bool k="changingTable" />
      <Bool k="changingTable" initial={true} />
      <Bool k="freeAdmission" initial={false} />
      <Bool k="bookingRequired" initial={true} />
      <Choice k="strollerIndoor" />
      <Choice k="liftAccess" initial="stairsOnly" />
      <Choice k="ageBands" />
      <Choice k="ageBands" initial={['baby', 'toddler']} />
    </div>
  );
}

const root = document.getElementById('root');
if (!root) throw new Error('#root를 찾지 못했습니다.');
createRoot(root).render(<Preview />);
