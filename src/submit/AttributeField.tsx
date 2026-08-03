import type { AttributeValue } from '../shared/attributeValue';
import type { AttributeDefinition } from '../shared/taxonomy';
import { AttributeBooleanField } from './AttributeBooleanField';
import { AttributeChoiceField } from './AttributeChoiceField';
import { AttributeNumberField } from './AttributeNumberField';
import { AttributeTextField } from './AttributeTextField';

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
}

export function AttributeField({ definition, value, onChange }: AttributeFieldProps) {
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
        />
      );

    case 'text':
      return (
        <AttributeTextField
          definition={definition}
          value={typeof value === 'string' ? value : undefined}
          onChange={onChange}
        />
      );

    default:
      return null;
  }
}
