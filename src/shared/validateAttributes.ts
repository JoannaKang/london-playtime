import type { AttributeValue } from './attributeValue';
import type { AttributeDefinition, NumberFormat } from './taxonomy';

/**
 * 유연한 스키마의 대가는 런타임 검증입니다.
 * 익명 제출을 받으므로, 정의에 없는 키가 DB에 쌓이지 않도록 여기서 막습니다.
 */

/** 입력 칸도 같은 값을 씁니다. 두 곳에 따로 적으면 폼이 통과시킨 값을 서버가 거절합니다. */
export const MAX_TEXT_LENGTH = 200;

/**
 * 입력 칸 옆에 붙이는 단위. 오류 문구도 같은 말을 씁니다.
 *
 * 여기 있는 이유는 MAX_TEXT_LENGTH와 같습니다 -- 칸이 「분」이라고 적어두고
 * 오류가 「600 이하로」라고 하면, 같은 값을 두 이름으로 부르는 셈입니다.
 */
const UNIT_LABEL: Record<string, string> = {
  minute: '분',
  gbp: '£',
};

/** 화면이 모르는 단위면 정의의 꼬리말로, 그것도 없으면 단위 없이 씁니다. */
export function unitLabel(format: NumberFormat | undefined): string {
  if (!format) return '';
  return UNIT_LABEL[format.storedUnit] ?? format.suffix ?? '';
}

export interface AttributeValidationResult {
  /** 검증을 통과한 값만 담깁니다. 저장은 이 값으로 하세요. */
  values: Record<string, AttributeValue>;
  /** 사용자에게 보여줄 한국어 오류 메시지. 이름까지 담은 완성된 문장입니다. */
  errors: string[];
  /**
   * 어느 칸이 왜 틀렸는지. 화면이 그 칸 옆에 그대로 붙입니다.
   *
   * errors와 따로 두는 이유는 **읽는 자리가 다르기** 때문입니다. 칸 옆에는
   * 이름을 다시 적을 필요가 없습니다 -- 라벨이 바로 위에 있으니까요.
   * errors는 칸이 안 보이는 자리(서버 응답)에서 혼자 서야 해서 이름을 답니다.
   *
   * 사용자가 고칠 수 있는 것만 담습니다. 「이 카테고리에 쓸 수 없다」는
   * 우리가 만든 상태라 붙일 칸 자체가 없고, 화면은 그런 값을 애초에
   * keepUsableAttributes로 버립니다.
   */
  fieldErrors: Record<string, string>;
}

export function validateAttributes(
  input: Record<string, unknown>,
  definitions: AttributeDefinition[],
  categorySlug: string,
): AttributeValidationResult {
  const values: Record<string, AttributeValue> = {};
  const errors: string[] = [];
  const fieldErrors: Record<string, string> = {};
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
      errors.push(`${definition.label}${josa(definition.label, '은', '는')} 이 카테고리에 쓸 수 없습니다.`);
      continue;
    }

    const parsed = parseValue(raw, definition);
    if (parsed === undefined) {
      /*
       * 여기만 칸 옆에 붙습니다. 사용자가 적은 값이 문제인 유일한 갈래이고,
       * 나머지 둘은 우리가 만든 상태라 고칠 칸이 없습니다.
       */
      const reason = reasonFor(definition);
      fieldErrors[key] = reason;
      // 칸이 안 보이는 자리에서 혼자 서야 하므로 이름을 답니다.
      errors.push(`${definition.label}${josa(definition.label, '을', '를')} ${reason}`);
      continue;
    }

    values[key] = parsed;
  }

  return { values, errors, fieldErrors };
}

/**
 * 왜 안 되는지를 정의에서 만듭니다.
 *
 * 문구를 코드에 박으면 속성 하나 추가에 배포가 붙습니다. 카테고리 목록을
 * 하드코딩하지 않는 것과 같은 이유입니다 -- 나중에 요금 칸이 생기면
 * 「£1에서 £50 사이로」가 저절로 나와야 합니다.
 */
function reasonFor(definition: AttributeDefinition): string {
  if (definition.type === 'number') {
    const { min, max } = definition.numberFormat ?? {};
    const unit = unitLabel(definition.numberFormat);

    if (min !== undefined && max !== undefined) {
      return `${min}${unit}에서 ${max}${unit} 사이로 적어주세요.`;
    }
    if (min !== undefined) return `${min}${unit} 이상으로 적어주세요.`;
    if (max !== undefined) return `${max}${unit} 이하로 적어주세요.`;
    return '숫자로 적어주세요.';
  }

  if (definition.type === 'text') {
    return `${MAX_TEXT_LENGTH}자까지 적을 수 있어요.`;
  }

  // 예/아니오와 고르기는 위젯이 유효한 값만 만듭니다. 여기 오는 것은
  // 폼을 거치지 않은 요청이라, 무엇이 문제인지 자세히 알려줄 이유가 없습니다.
  return '고를 수 있는 답 중에서 골라주세요.';
}

/**
 * 받침에 맞는 조사를 고릅니다. 「하이체어은(는)」을 안 만들기 위한 것입니다.
 *
 * 한글 음절은 유니코드에서 초성·중성·종성이 규칙적으로 배열돼 있어서,
 * 시작점에서의 거리를 28로 나눈 나머지가 0이 아니면 받침이 있습니다.
 * 한글이 아니면(영문 키 등) 판단하지 않고 둘 다 적습니다 -- 틀린 조사보다
 * 괄호가 낫습니다.
 */
export function josa(word: string, afterBatchim: string, afterVowel: string): string {
  const code = word.trim().slice(-1).charCodeAt(0);
  if (Number.isNaN(code) || code < 0xac00 || code > 0xd7a3) {
    return `${afterBatchim}(${afterVowel})`;
  }

  return (code - 0xac00) % 28 === 0 ? afterVowel : afterBatchim;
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
