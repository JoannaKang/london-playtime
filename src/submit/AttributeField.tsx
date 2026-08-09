import type { AttributeValue } from '../shared/attributeValue';
import type { AttributeDefinition } from '../shared/taxonomy';
import { AttributeBooleanField } from './AttributeBooleanField';
import { AttributeChoiceField } from './AttributeChoiceField';
import { AttributeNumberField } from './AttributeNumberField';
import { AttributeTextField } from './AttributeTextField';
import './AttributeField.css';

/**
 * 정의를 보고 알맞은 입력 칸을 고릅니다.
 *
 * 폼은 어떤 속성이 있는지 미리 알지 못합니다. 카테고리를 고르면 그때
 * attributesForCategory가 준 목록을 받아 하나씩 이 컴포넌트에 넘깁니다.
 * 그래서 속성을 추가하는 데 화면 코드를 고칠 일이 없습니다.
 *
 * 모르는 타입이 오면 아무것도 그리지 않습니다. 정의는 데이터라서 화면보다
 * 먼저 늘어날 수 있고, 그때 폼이 예외로 죽으면 속성 하나 때문에 제출 자체가
 * 막힙니다. 그릴 수 없는 칸 하나를 조용히 건너뛰는 편이 낫습니다.
 *
 * 값의 타입은 여기서 좁힙니다. 위쪽은 어떤 속성이 무슨 타입인지 모른 채
 * Record<string, AttributeValue>로 들고 있고, 각 칸은 자기 타입만 압니다.
 * 저장된 값과 정의가 어긋나 있으면(운영 중 타입을 바꾼 경우) 값이 없는 것으로
 * 봅니다. 엉뚱한 타입을 칸에 밀어넣으면 그때부터 화면이 예측 불가가 됩니다.
 */

export interface AttributeFieldProps {
  definition: AttributeDefinition;
  /**
   * unknown인 이유는 이 값이 아직 검증을 지나지 않았기 때문입니다.
   * 저장소에서 되살렸거나 운영 중 타입이 바뀐 값일 수 있습니다.
   * 좁히는 일은 아래 각 갈래가 합니다.
   */
  value: unknown;
  /** undefined는 "모름"입니다. 저장할 때 키째로 빼세요. */
  onChange: (value: AttributeValue | undefined) => void;
  /**
   * 이 칸이 왜 막고 있는지. 없으면 아무것도 안 그립니다.
   *
   * 오류를 각 칸이 아니라 여기서 그립니다. 칸이 넷인데 저마다 그리면
   * 언젠가 하나만 aria-describedby가 빠지고, 그 칸은 눈으로는 붉은 글씨가
   * 멀쩡히 보이는데 화면 낭독에서만 조용합니다.
   */
  error?: string;
}

export function AttributeField({ definition, value, onChange, error }: AttributeFieldProps) {
  const errorId = error ? `${definition.key}-error` : undefined;
  const field = control(definition, value, onChange, error !== undefined, errorId);

  /*
   * 그릴 수 없는 타입이면 껍데기도 안 그립니다.
   *
   * 빈 껍데기를 남기면 목록의 gap이 그 자리에도 붙어서, 없는 칸이 여백으로
   * 보입니다. 오류 문구도 함께 삼킵니다 -- 볼 수 없는 칸을 고치라고
   * 말하는 것이 이 작업에서 고치고 있는 바로 그 문제입니다.
   */
  if (!field) return null;

  return (
    /*
     * 붉은 테두리는 여기 붙은 표시를 보고 CSS가 그립니다.
     *
     * 칸의 생김새가 셋입니다 -- 적는 칸(input), 예/아니오(버튼 셋),
     * 고르기(버튼 여럿). 테두리를 둘러야 하는 요소가 저마다 달라서,
     * 각 칸이 자기 모양을 알고 그리는 대신 바깥에서 한 번 표시하고
     * CSS가 모양별로 받습니다.
     */
    <div className="attr-field" data-invalid={error ? 'true' : undefined}>
      {field}
      {error && (
        <p className="attr-field__error" id={errorId}>
          {error}
        </p>
      )}
    </div>
  );
}

function control(
  definition: AttributeDefinition,
  value: unknown,
  onChange: (value: AttributeValue | undefined) => void,
  invalid: boolean,
  describedBy: string | undefined,
) {
  switch (definition.type) {
    case 'boolean':
      return (
        <AttributeBooleanField
          definition={definition}
          value={typeof value === 'boolean' ? value : undefined}
          onChange={onChange}
        />
      );

    case 'select':
      return (
        <AttributeChoiceField
          definition={definition}
          value={typeof value === 'string' ? value : undefined}
          onChange={onChange}
        />
      );

    case 'multiselect':
      return (
        <AttributeChoiceField
          definition={definition}
          value={Array.isArray(value) ? value : undefined}
          onChange={onChange}
        />
      );

    case 'number':
      return (
        <AttributeNumberField
          definition={definition}
          value={typeof value === 'number' ? value : undefined}
          onChange={onChange}
          invalid={invalid}
          describedBy={describedBy}
        />
      );

    case 'text':
      return (
        <AttributeTextField
          definition={definition}
          value={typeof value === 'string' ? value : undefined}
          onChange={onChange}
          invalid={invalid}
          describedBy={describedBy}
        />
      );

    default:
      return null;
  }
}
