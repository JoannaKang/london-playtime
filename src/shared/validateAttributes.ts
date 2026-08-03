import type { AttributeValue } from './attributeValue';
import type { AttributeDefinition } from './taxonomy';

/**
 * 유연한 스키마의 대가는 런타임 검증입니다.
 * 익명 제출을 받으므로, 정의에 없는 키가 DB에 쌓이지 않도록 여기서 막습니다.
 */

/** 입력 칸도 같은 값을 씁니다. 두 곳에 따로 적으면 폼이 통과시킨 값을 서버가 거절합니다. */
export const MAX_TEXT_LENGTH = 200;

export interface AttributeValidationResult {
  /** 검증을 통과한 값만 담깁니다. 저장은 이 값으로 하세요. */
  values: Record<string, AttributeValue>;
  /** 사용자에게 보여줄 한국어 오류 메시지. */
  errors: string[];
}

export function validateAttributes(
  input: Record<string, unknown>,
  definitions: AttributeDefinition[],
  categorySlug: string,
): AttributeValidationResult {
  const values: Record<string, AttributeValue> = {};
  const errors: string[] = [];
  const definitionByKey = new Map(definitions.map((definition) => [definition.key, definition]));

  for (const [key, raw] of Object.entries(input)) {
    const definition = definitionByKey.get(key);

    if (!definition) {
      errors.push(`알 수 없는 속성입니다: ${key}`);
      continue;
    }

    // 한때 유효했던 속성이 비활성화된 경우입니다. 오류 대신 조용히 버립니다.
    if (!definition.isActive) continue;

    // categorySlugs가 비어 있으면 전체 카테고리 공통입니다.
    if (definition.categorySlugs.length > 0 && !definition.categorySlugs.includes(categorySlug)) {
      errors.push(`${definition.label}은(는) 이 카테고리에 쓸 수 없습니다.`);
      continue;
    }

    const parsed = parseValue(raw, definition);
    if (parsed === undefined) {
      errors.push(`${definition.label}의 값이 올바르지 않습니다.`);
      continue;
    }

    values[key] = parsed;
  }

  return { values, errors };
}

function parseValue(raw: unknown, definition: AttributeDefinition): AttributeValue | undefined {
  switch (definition.type) {
    case 'boolean':
      return typeof raw === 'boolean' ? raw : undefined;

    case 'number': {
      if (typeof raw !== 'number' || !Number.isFinite(raw)) return undefined;
      // 범위는 속성마다 다르므로 정의가 정합니다. 머무는 시간의 600분과
      // 층수의 600은 전혀 다른 이야기입니다.
      const { min, max } = definition.numberFormat ?? {};
      if (min !== undefined && raw < min) return undefined;
      if (max !== undefined && raw > max) return undefined;
      return raw;
    }

    case 'text':
      if (typeof raw !== 'string') return undefined;
      return raw.trim().length > 0 && raw.length <= MAX_TEXT_LENGTH ? raw.trim() : undefined;

    case 'select':
      if (typeof raw !== 'string') return undefined;
      return hasOption(definition, raw) ? raw : undefined;

    case 'multiselect': {
      if (!Array.isArray(raw)) return undefined;
      const selected = raw.filter((item): item is string => typeof item === 'string');
      if (selected.length !== raw.length) return undefined;
      if (!selected.every((item) => hasOption(definition, item))) return undefined;
      return [...new Set(selected)];
    }
  }
}

function hasOption(definition: AttributeDefinition, value: string): boolean {
  return definition.options?.some((option) => option.value === value) ?? false;
}
