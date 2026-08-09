import { unitLabel } from '../shared/validateAttributes';
import type { AttributeDefinition, NumberFormat } from '../shared/taxonomy';
import './AttributeTypedField.css';

/**
 * 숫자를 적는 칸.
 *
 * 비워두면 모름입니다. 여기엔 "모름" 버튼을 두지 않습니다. 빈 입력 칸은
 * 그 자체로 답하지 않았다는 뜻으로 읽히고, 예/아니오와 달리 "0"이 "없음"으로
 * 오해될 여지도 없습니다.
 *
 * 단위는 라벨에 붙이지 않고 칸 옆에 둡니다. 정의의 라벨은 "머무는 시간"이지
 * "머무는 시간(분)"이 아닙니다. 단위는 값을 적을 때 붙는 것이지 이름의 일부가
 * 아니고, 나중에 표현 방식을 바꿔도 이름은 그대로여야 합니다.
 */

export interface AttributeNumberFieldProps {
  definition: AttributeDefinition;
  /** 비어 있으면 undefined입니다. */
  value: number | undefined;
  onChange: (value: number | undefined) => void;
  /** 막고 있는 칸인지. 테두리와 낭독 둘 다 이 값을 봅니다. */
  invalid?: boolean;
  /** 오류 문구의 id. AttributeField가 그 문구를 그리고 이름만 넘겨줍니다. */
  describedBy?: string;
}

export function AttributeNumberField({
  definition,
  value,
  onChange,
  invalid = false,
  describedBy,
}: AttributeNumberFieldProps) {
  const format = definition.numberFormat;
  const inputId = `${definition.key}-input`;

  const handle = (raw: string) => {
    const trimmed = raw.trim();
    // 지우는 중에는 아직 틀린 게 아닙니다. 비면 모름으로 되돌립니다.
    if (trimmed === '') return onChange(undefined);

    const parsed = Number(trimmed);
    // 범위 밖 값도 그대로 올려보냅니다. 타이핑 도중에 60을 적으려면 6을
    // 거쳐야 하는데, 여기서 막으면 최솟값 위쪽 숫자를 아예 적을 수 없습니다.
    // 범위 검사는 제출할 때 validateAttributes가 합니다.
    if (!Number.isFinite(parsed)) return;
    onChange(parsed);
  };

  return (
    <div className="typed-field">
      <label className="typed-field__label" htmlFor={inputId}>
        {definition.label}
      </label>
      <div className="typed-field__row">
        <input
          id={inputId}
          className="typed-field__input"
          // type="number"를 쓰지 않습니다. 스피너가 붙고, 휠로 값이 바뀌고,
          // 브라우저마다 다르게 동작합니다. 필요한 건 숫자 키패드뿐입니다.
          type="text"
          inputMode="numeric"
          value={value ?? ''}
          onChange={(event) => handle(event.target.value)}
          aria-invalid={invalid ? true : undefined}
          aria-describedby={describes(definition, format, describedBy)}
        />
        {unitLabel(format) && <span className="typed-field__unit">{unitLabel(format)}</span>}
      </div>
      {format?.approximate && (
        <p className="typed-field__hint" id={`${definition.key}-hint`}>
          대략이면 돼요
        </p>
      )}
    </div>
  );
}

/**
 * 힌트를 안 그렸는데 가리키면 스크린 리더가 빈 곳을 읽습니다.
 *
 * 오류가 있으면 힌트와 함께 읽습니다. 오류만 읽으면 「대략이면 돼요」라는
 * 사실이 안 들리고, 그 말이 있어야 범위를 못 맞추겠으면 비워도 된다는
 * 걸 압니다.
 */
function describes(
  definition: AttributeDefinition,
  format: NumberFormat | undefined,
  errorId: string | undefined,
): string | undefined {
  const ids = [format?.approximate ? `${definition.key}-hint` : null, errorId ?? null];
  const joined = ids.filter(Boolean).join(' ');
  return joined || undefined;
}
