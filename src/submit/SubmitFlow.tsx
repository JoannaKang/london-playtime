import { useEffect, useState, type ReactNode } from 'react';
import type { Coordinates, Place } from '../shared/place';
import type { PlaceDraft } from '../shared/placeDraft';
import type { AttributeDefinition, Category } from '../shared/taxonomy';
import { validateDraft, type DraftField, type ValidatedDraft } from '../shared/validateDraft';
import { AttributeStep } from './AttributeStep';
import { BasicsStep } from './BasicsStep';
import { LocationStep } from './LocationStep';
import { clearDraft, readDraft, writeDraft } from './draftStorage';
import './SubmitFlow.css';

/**
 * 세 단계를 잇습니다.
 *
 *   어디예요?  →  어떤 곳이에요?  →  부모가 궁금해할 것(선택)
 *
 * 마지막 단계는 통째로 건너뛸 수 있습니다. 속성을 하나도 안 채워도 장소는
 * 지도에 오릅니다. 채우라고 붙잡으면 아무것도 안 들어옵니다.
 *
 * 검증은 "다음"을 누른 그 순간에만 합니다. 적는 도중에 빨간 글씨를 띄우는 것은
 * 아직 틀리지 않은 사람에게 틀렸다고 말하는 것입니다. 대신 한 번 오류가
 * 붙은 뒤에는 고치는 대로 사라져야 하므로, 값이 바뀌면 그 칸의 오류를 지웁니다.
 */

type StepName = 'location' | 'basics' | 'attributes';

/** 각 단계에서 다음으로 가기 전에 확인할 것들입니다. */
const REQUIRED: Record<StepName, DraftField[]> = {
  location: ['location', 'address'],
  basics: ['name', 'categorySlug', 'summary'],
  attributes: [],
};

const ORDER: StepName[] = ['location', 'basics', 'attributes'];

export interface SubmitFlowProps {
  categories: Category[];
  definitions: AttributeDefinition[];
  /** 이미 지도에 있는 장소. 근처 중복을 알려주는 데 씁니다. */
  places?: Place[];
  /**
   * 지도 자리. 위치 단계에서만 부릅니다.
   *
   * 완성된 요소가 아니라 함수로 받는 이유는, 지도 안의 핀이 초안의 좌표와
   * 양방향으로 이어져야 하기 때문입니다. 초안은 이 컴포넌트가 들고 있으므로
   * 바깥에서 미리 만들어 넘기면 그 연결이 끊깁니다.
   */
  renderMap?: (props: {
    center: Coordinates | null;
    onChange: (location: Coordinates) => void;
  }) => ReactNode;
  onSubmit: (draft: ValidatedDraft) => void;
  onCancel: () => void;
  /** 테스트와 미리보기에서 갈아끼웁니다. */
  storage?: Storage;
}

export function SubmitFlow({
  categories,
  definitions,
  places = [],
  renderMap,
  onSubmit,
  onCancel,
  storage = sessionStorage,
}: SubmitFlowProps) {
  const [step, setStep] = useState<StepName>('location');
  const [draft, setDraft] = useState<PlaceDraft>(() => readDraft(storage));
  const [errors, setErrors] = useState<Partial<Record<DraftField, string>>>({});

  useEffect(() => {
    writeDraft(storage, draft);
  }, [storage, draft]);

  const patch = (changes: Partial<PlaceDraft>) => {
    setDraft((current) => ({ ...current, ...changes }));
    // 고치는 중인 칸의 오류는 즉시 거둡니다. 이미 고쳤는데도 빨간 글씨가
    // 남아 있으면 무엇이 문제인지 알 수 없습니다.
    setErrors((current) => {
      const next = { ...current };
      for (const key of Object.keys(changes)) delete next[key as DraftField];
      return next;
    });
  };

  const result = validateDraft(draft, categories, definitions);

  const goNext = () => {
    const blocking = REQUIRED[step].filter((field) => result.fieldErrors[field]);
    if (blocking.length > 0) {
      setErrors(Object.fromEntries(blocking.map((field) => [field, result.fieldErrors[field]!])));
      return;
    }

    const index = ORDER.indexOf(step);
    if (index < ORDER.length - 1) return setStep(ORDER[index + 1]);

    // 마지막 단계입니다. 여기서는 전부를 다시 봅니다. 앞 단계를 지나온 뒤에도
    // 값이 바뀌었을 수 있고, 속성 오류는 어느 단계에도 속하지 않습니다.
    if (!result.value) return setErrors(result.fieldErrors);

    clearDraft(storage);
    onSubmit(result.value);
  };

  const goBack = () => {
    const index = ORDER.indexOf(step);
    // 첫 단계에서 뒤로 가면 폼을 닫습니다. 적은 것은 보존되므로 다시 열면
    // 그대로 이어집니다.
    if (index === 0) return onCancel();
    setStep(ORDER[index - 1]);
  };

  return (
    <div className="submit-flow" role="dialog" aria-modal="true" aria-label="장소 등록">
      <div className="submit-flow__body">
        {step === 'location' && (
          <LocationStep
            location={draft.location}
            address={draft.address}
            onLocation={(location) => patch({ location })}
            onAddress={(address) => patch({ address })}
            errors={errors}
            places={places}
          >
            {renderMap?.({ center: draft.location, onChange: (location) => patch({ location }) })}
          </LocationStep>
        )}

        {step === 'basics' && (
          <BasicsStep categories={categories} draft={draft} onChange={patch} errors={errors} />
        )}

        {step === 'attributes' && (
          <AttributeStep
            definitions={definitions}
            categorySlug={draft.categorySlug}
            values={draft.attributes}
            onChange={(attributes) => patch({ attributes })}
          />
        )}
      </div>

      {result.attributeErrors.length > 0 && (
        <p className="submit-flow__error" role="alert">
          {result.attributeErrors[0]}
        </p>
      )}

      <div className="submit-flow__actions">
        <button type="button" className="submit-flow__back" onClick={goBack}>
          {step === 'location' ? '그만두기' : '이전'}
        </button>
        <button type="button" className="submit-flow__next" onClick={goNext}>
          {step === 'attributes' ? '보내기' : '다음'}
        </button>
      </div>

      {step === 'attributes' && (
        <p className="submit-flow__note">관리자 확인 후 지도에 올라가요.</p>
      )}
    </div>
  );
}
