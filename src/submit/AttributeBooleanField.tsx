import type { AttributeDefinition } from '../shared/taxonomy';
import { useRadioKeys } from './useRadioKeys';
import './AttributeBooleanField.css';

/**
 * 예 / 아니오 / 모름을 고르는 칸.
 *
 * 체크박스를 쓰지 않습니다. 체크박스는 구조적으로 두 상태뿐인데, 우리가 반드시
 * 구분해야 하는 것이 바로 그 둘입니다.
 *
 *   false     — 가서 확인했더니 없었다
 *   undefined — 아무도 확인하지 않았다
 *
 * 안 누른 체크박스는 "없음"으로 읽힙니다. 그러면 아무도 안 가본 곳이 기저귀
 * 갈이대가 없다고 기록되고, 그 정보를 믿은 부모가 헛걸음합니다.
 *
 * 기본값은 "모름"이 눌린 상태입니다. 아무것도 안 눌린 채로 두면 "아직 안 한 일"
 * 처럼 보여서 부담이 됩니다. 이미 답한 상태로 시작해야 건너뛰기가 쉽습니다.
 */

/** 규칙이 없으면 내려앉을 기본 표현. `있음/없음`은 모든 속성에 맞지는 않습니다. */
const FALLBACK = { true: '예', false: '아니오' } as const;
const UNKNOWN_LABEL = '모름';

export interface AttributeBooleanFieldProps {
  definition: AttributeDefinition;
  /** 키가 없는 상태를 undefined로 받습니다. false와 다릅니다. */
  value: boolean | undefined;
  /** "모름"을 고르면 undefined가 옵니다. 저장할 때 키째로 빼세요. */
  onChange: (value: boolean | undefined) => void;
}

export function AttributeBooleanField({
  definition,
  value,
  onChange,
}: AttributeBooleanFieldProps) {
  // 라벨을 정의에서 읽습니다. `입장료: 있음`은 말이 안 되고 `입장료: 무료`가 맞습니다.
  const display = definition.booleanDisplay;
  const choices: { key: string; label: string; value: boolean | undefined }[] = [
    { key: 'true', label: display?.true.text ?? FALLBACK.true, value: true },
    { key: 'false', label: display?.false.text ?? FALLBACK.false, value: false },
    { key: 'unknown', label: UNKNOWN_LABEL, value: undefined },
  ];
  const { ref, onKeyDown } = useRadioKeys((index) => onChange(choices[index].value));

  return (
    <div className="bool-field">
      <span className="bool-field__label" id={`${definition.key}-label`}>
        {definition.label}
      </span>
      <div
        ref={ref}
        className="bool-field__choices"
        role="radiogroup"
        aria-labelledby={`${definition.key}-label`}
        onKeyDown={onKeyDown}
      >
        {choices.map((choice) => {
          const checked = value === choice.value;

          return (
            <button
              key={choice.key}
              type="button"
              role="radio"
              aria-checked={checked}
              // 고른 답만 Tab을 받습니다. 셋이 각자 Tab을 먹으면 폼이 길어집니다.
              tabIndex={checked ? 0 : -1}
              className="bool-field__choice"
              data-choice={choice.key}
              onClick={() => onChange(choice.value)}
            >
              {choice.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
