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
  /** 막고 있는 칸인지. 테두리와 낭독 둘 다 이 값을 봅니다. */
  invalid?: boolean;
  /** 오류 문구의 id. AttributeField가 그 문구를 그리고 이름만 넘겨줍니다. */
  describedBy?: string;
}

export function AttributeTextField({
  definition,
  value,
  onChange,
  invalid = false,
  describedBy,
}: AttributeTextFieldProps) {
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
        aria-invalid={invalid ? true : undefined}
        // 글자 수와 오류가 둘 다 있으면 둘 다 읽힙니다. 한계에 걸려 막힌
        // 경우라 남은 글자 수가 곧 무엇을 지워야 하는지를 말해줍니다.
        aria-describedby={
          [showCount ? `${definition.key}-count` : null, describedBy ?? null]
            .filter(Boolean)
            .join(' ') || undefined
        }
      />
      {showCount && (
        <p className="typed-field__count" id={`${definition.key}-count`} aria-live="polite">
          {text.length} / {MAX_TEXT_LENGTH}자
        </p>
      )}
    </div>
  );
}
