import type { AttributeDefinition } from '../shared/taxonomy';
import { MAX_TEXT_LENGTH } from '../shared/validateAttributes';
import './AttributeTypedField.css';

/**
 * 자유롭게 적는 칸.
 *
 * 지금 활성 속성 중에는 text 타입이 없지만 정의는 운영 중에 늘어납니다.
 * 타입 하나가 그려지지 않으면 그 속성은 폼에서 통째로 사라지고, 운영자는
 * 정의를 추가했는데 왜 안 나오는지 알 수 없습니다.
 *
 * 글자 수는 한계에 가까워졌을 때만 보여줍니다. 늘 떠 있으면 짧게 쓰라는
 * 재촉으로 읽혀서, 정작 도움이 되는 구체적인 이야기가 빠집니다.
 */

/** 남은 여유가 이만큼 아래로 떨어지면 셈을 보여줍니다. */
const COUNT_FROM = MAX_TEXT_LENGTH - 20;

export interface AttributeTextFieldProps {
  definition: AttributeDefinition;
  /** 비어 있으면 undefined입니다. */
  value: string | undefined;
  onChange: (value: string | undefined) => void;
}

export function AttributeTextField({ definition, value, onChange }: AttributeTextFieldProps) {
  const text = value ?? '';
  const inputId = `${definition.key}-input`;
  const showCount = text.length >= COUNT_FROM;

  return (
    <div className="typed-field">
      <label className="typed-field__label" htmlFor={inputId}>
        {definition.label}
      </label>
      <input
        id={inputId}
        className="typed-field__input"
        type="text"
        value={text}
        maxLength={MAX_TEXT_LENGTH}
        // 공백만 남은 것은 안 적은 것과 같습니다. 다만 여기서 다듬지는 않습니다.
        // 타이핑 도중에 단어 사이 공백이 사라지면 글을 쓸 수 없습니다.
        onChange={(event) => onChange(event.target.value.trim() === '' ? undefined : event.target.value)}
        aria-describedby={showCount ? `${definition.key}-count` : undefined}
      />
      {showCount && (
        <p className="typed-field__count" id={`${definition.key}-count`} aria-live="polite">
          {text.length} / {MAX_TEXT_LENGTH}자
        </p>
      )}
    </div>
  );
}
