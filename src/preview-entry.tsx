import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { createGoogleMapsLoader } from './maps/googleMapsLoader';
import { MapView } from './maps/MapView';
import type { AttributeValue } from './shared/attributeValue';
import type { Coordinates } from './shared/place';
import { INITIAL_ATTRIBUTES, INITIAL_CATEGORIES, type AttributeDefinition } from './shared/taxonomy';
import { AttributeStep } from './submit/AttributeStep';
import { BasicsStep, type BasicsDraft } from './submit/BasicsStep';
import { LocationStep } from './submit/LocationStep';
import { PinPicker } from './submit/PinPicker';
import './index.css';

/**
 * 아직 앱에 붙지 않은 조각을 눈으로 보기 위한 페이지입니다. npm run shot:preview.
 *
 * 여기서만 INITIAL_ATTRIBUTES를 직접 읽습니다. 화면 코드는 정의를 useTaxonomy로
 * 받아야 하지만, 이 페이지는 화면이 아니라 조각을 세워두는 받침대입니다.
 * 그리기만 하고 판단은 하지 않으므로 정의가 어디서 왔는지가 중요하지 않습니다.
 */

const loadScript = createGoogleMapsLoader(import.meta.env.VITE_GOOGLE_MAPS_API_KEY);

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

/** 위치 단계. 지도는 앱과 같은 로더로 띄우되 스크린샷에서는 스텁이 받습니다. */
function Location() {
  const [location, setLocation] = useState<Coordinates | null>(null);
  const [address, setAddress] = useState('');

  return (
    <LocationStep
      location={location}
      address={address}
      onLocation={setLocation}
      onAddress={setAddress}
    >
      <MapView loadScript={loadScript} zoom={17}>
        <PinPicker center={location} onChange={setLocation} />
      </MapView>
    </LocationStep>
  );
}

/** 코어 단계. 여기서 고른 카테고리가 아래 속성 단계를 바꿉니다. */
function Basics({ onCategory }: { onCategory: (slug: string) => void }) {
  const [draft, setDraft] = useState<BasicsDraft>({ name: '', categorySlug: '', summary: '' });

  return (
    <BasicsStep
      categories={INITIAL_CATEGORIES}
      draft={draft}
      onChange={(patch) => {
        setDraft((current) => ({ ...current, ...patch }));
        if (patch.categorySlug) onCategory(patch.categorySlug);
      }}
      errors={{ summary: '조금만 더 적어주세요. 다른 부모가 갈지 말지 정하는 근거가 돼요.' }}
    />
  );
}

function Preview() {
  const [categorySlug, setCategorySlug] = useState('cafe');

  return (
    <div style={{ background: 'var(--surface)', minHeight: '100vh' }}>
      <Location />
      <Basics onCategory={setCategorySlug} />
      <Step key={categorySlug} categorySlug={categorySlug} />
    </div>
  );
}

const root = document.getElementById('root');
if (!root) throw new Error('#root를 찾지 못했습니다.');
createRoot(root).render(<Preview />);
