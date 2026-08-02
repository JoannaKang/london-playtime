import type { Place } from '../shared/place';
import type { AttributeDefinition } from '../shared/taxonomy';

/**
 * 속성 하나를 화면에 보여줄 한 줄로 바꿉니다.
 *
 * 보여줄 게 없으면 null입니다. 값이 없는 것과 "없다"는 답은 다릅니다.
 * 아직 아무도 확인하지 않은 항목을 "없음"으로 보여주면 거짓말이 됩니다.
 */
export function describeAttribute(place: Place, definition: AttributeDefinition): string | null {
  const value = place.attributes[definition.key];
  if (value === undefined) return null;

  switch (definition.type) {
    case 'boolean':
      // 참일 때만 보여줍니다. "하이체어 없음"까지 배지로 달면
      // 정작 있는 것들이 묻힙니다.
      return value === true ? definition.label : null;

    case 'select':
      return typeof value === 'string' ? optionLabel(definition, value) : null;

    case 'multiselect': {
      if (!Array.isArray(value) || value.length === 0) return null;
      const labels = value.map((item) => optionLabel(definition, item)).filter((label) => label !== null);
      return labels.length > 0 ? `${definition.label} ${labels.join(', ')}` : null;
    }

    case 'number':
      return typeof value === 'number' ? `${definition.label} ${value}` : null;

    case 'text':
      return typeof value === 'string' && value !== '' ? `${definition.label} ${value}` : null;

    default:
      // 정의가 DB에 있어서 화면이 모르는 타입이 먼저 들어올 수 있습니다.
      // 빈 칸이나 오류 대신 조용히 건너뜁니다.
      return null;
  }
}

/**
 * 코드값 대신 사람이 읽는 이름을 씁니다.
 * 선택지가 정의에서 빠졌다면 보여줄 이름이 없으므로 건너뜁니다.
 */
function optionLabel(definition: AttributeDefinition, value: string): string | null {
  return definition.options?.find((option) => option.value === value)?.label ?? null;
}
