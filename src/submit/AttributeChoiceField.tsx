import type { AttributeDefinition } from '../shared/taxonomy';
import { useRadioKeys } from './useRadioKeys';
import './AttributeChoiceField.css';

/**
 * 목록에서 고르는 칸. 하나만 고르는 select와 여러 개 고르는 multiselect를 함께 그립니다.
 *
 * 둘의 모양이 다릅니다.
 *
 *   select      세로로 쌓은 전폭 행 + 맨 아래 "모름"
 *   multiselect 가로로 흐르는 토글 칩, "모름" 없음
 *
 * select를 가로 세그먼트로 만들지 않는 이유는 답이 문장이기 때문입니다.
 * "매장 안까지 가능" 셋을 폰 너비에 나란히 넣으면 글자가 잘리거나 줄바꿈됩니다.
 *
 * multiselect에 "모름" 칩을 두지 않는 이유는 비워둔 것이 곧 모름이기 때문입니다.
 * 대신 아무것도 안 고른 상태를 빈 배열로 내보내면 안 됩니다. 빈 배열은
 * "확인해봤는데 해당하는 연령이 없다"는 값이 되어 저장됩니다.
 *
 * 답에 tone 색을 칠하지 않습니다. 폼에서 "계단만 있음"이 빨갛게 보이면
 * 고르면 안 되는 답으로 읽혀 데이터가 왜곡됩니다. tone은 조회 화면의 것입니다.
 */

const UNKNOWN_LABEL = '모름';

export interface AttributeChoiceFieldProps {
  definition: AttributeDefinition;
  /** select는 string, multiselect는 string[]. 모름은 undefined입니다. */
  value: string | string[] | undefined;
  /** 아무것도 고르지 않으면 undefined가 옵니다. 저장할 때 키째로 빼세요. */
  onChange: (value: string | string[] | undefined) => void;
}

export function AttributeChoiceField({ definition, value, onChange }: AttributeChoiceFieldProps) {
  const options = definition.options ?? [];
  // 정의에 답 목록이 없으면 고를 것이 없습니다. 빈 칸을 그려 자리만 차지하는
  // 대신 아예 그리지 않습니다. 운영자가 목록을 채우면 그때 나타납니다.
  if (options.length === 0) return null;

  const labelId = `${definition.key}-label`;
  const multi = definition.type === 'multiselect';
  const selected = multi ? (Array.isArray(value) ? value : []) : [];

  /*
   * 화면에 그리는 순서가 곧 순번입니다. 정의된 답 다음에 "모름"이 하나 더
   * 붙으므로, 마지막 순번은 답이 아니라 undefined입니다.
   * 여러 개 고르는 칸에는 라디오가 없어서 이 훅이 아무 일도 하지 않습니다.
   */
  const { ref, onKeyDown } = useRadioKeys((index) => onChange(options[index]?.value));

  const toggle = (optionValue: string) => {
    const next = selected.includes(optionValue)
      ? selected.filter((item) => item !== optionValue)
      : [...selected, optionValue];

    // 빈 배열은 "확인해봤는데 없다"입니다. 우리가 뜻하는 것은 "아직 모른다"입니다.
    onChange(next.length > 0 ? next : undefined);
  };

  return (
    <div className={`choice-field choice-field--${multi ? 'multi' : 'single'}`}>
      <span className="choice-field__label" id={labelId}>
        {definition.label}
        {multi && <span className="choice-field__hint">해당하는 걸 모두 골라주세요</span>}
      </span>

      <div
        ref={ref}
        className="choice-field__options"
        role={multi ? 'group' : 'radiogroup'}
        aria-labelledby={labelId}
        onKeyDown={onKeyDown}
      >
        {options.map((option) => {
          const on = multi ? selected.includes(option.value) : value === option.value;

          return (
            <button
              key={option.value}
              type="button"
              className="choice-field__option"
              // 여러 개 고르는 칸에 radio를 쓰면 하나만 고를 수 있다고 안내됩니다.
              {...(multi
                ? { 'aria-pressed': on }
                : // 고른 답만 Tab을 받습니다. 답이 다섯 개인 칸도 Tab 한 번입니다.
                  { role: 'radio' as const, 'aria-checked': on, tabIndex: on ? 0 : -1 })}
              onClick={() => (multi ? toggle(option.value) : onChange(option.value))}
            >
              {option.label}
            </button>
          );
        })}

        {!multi && (
          <button
            type="button"
            role="radio"
            className="choice-field__option choice-field__option--unknown"
            aria-checked={value === undefined}
            tabIndex={value === undefined ? 0 : -1}
            onClick={() => onChange(undefined)}
          >
            {UNKNOWN_LABEL}
          </button>
        )}
      </div>
    </div>
  );
}
