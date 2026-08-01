import type { AttributeValue } from '../src/shared/attributeValue';
import type { AttributeDefinition } from '../src/shared/taxonomy';

/**
 * 스프레드시트 한 칸을 속성 값으로 바꿉니다.
 *
 * 시트를 사람이 직접 채우므로 표기를 너그럽게 받습니다.
 * 선택지는 코드값(welcome)뿐 아니라 한국어 라벨("매장 안까지 가능")로도 씁니다.
 * 사람이 코드값을 외워서 입력해야 한다면 그 시트는 실제로 쓰이지 않습니다.
 */

const TRUE_WORDS = new Set(['y', 'yes', 'true', 'o', '1', '예', '있음']);
const FALSE_WORDS = new Set(['n', 'no', 'false', 'x', '0', '아니오', '없음']);

/** 빈 칸과 잘못 쓴 값을 구분합니다. 빈 칸은 "모름"이지 오류가 아닙니다. */
export type CellResult =
  | { kind: 'empty' }
  | { kind: 'value'; value: AttributeValue }
  | { kind: 'invalid'; expected: string };

export function parseAttributeCell(raw: string, definition: AttributeDefinition): CellResult {
  const text = raw.trim();
  if (text === '') return { kind: 'empty' };

  switch (definition.type) {
    case 'boolean': {
      const word = text.toLowerCase();
      if (TRUE_WORDS.has(word)) return { kind: 'value', value: true };
      if (FALSE_WORDS.has(word)) return { kind: 'value', value: false };
      return { kind: 'invalid', expected: 'Y 또는 N' };
    }

    case 'number': {
      const parsed = Number(text);
      if (!Number.isFinite(parsed)) return { kind: 'invalid', expected: '숫자' };
      return { kind: 'value', value: parsed };
    }

    case 'text':
      return { kind: 'value', value: text };

    case 'select': {
      const matched = matchOption(text, definition);
      if (!matched) return { kind: 'invalid', expected: optionHint(definition) };
      return { kind: 'value', value: matched };
    }

    case 'multiselect': {
      const parts = text
        .split(/[|,]/)
        .map((part) => part.trim())
        .filter((part) => part !== '');

      const matched: string[] = [];
      for (const part of parts) {
        const value = matchOption(part, definition);
        if (!value) return { kind: 'invalid', expected: optionHint(definition) };
        if (!matched.includes(value)) matched.push(value);
      }

      if (matched.length === 0) return { kind: 'empty' };
      return { kind: 'value', value: matched };
    }
  }
}

/** 코드값과 한국어 라벨을 모두 받습니다. */
function matchOption(text: string, definition: AttributeDefinition): string | undefined {
  const lowered = text.toLowerCase();

  return definition.options?.find(
    (option) => option.value.toLowerCase() === lowered || option.label === text,
  )?.value;
}

function optionHint(definition: AttributeDefinition): string {
  return definition.options?.map((option) => option.label).join(' / ') ?? '선택지 없음';
}
