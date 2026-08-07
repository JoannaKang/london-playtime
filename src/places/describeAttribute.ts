import type { Place } from '../shared/place';
import type { AttributeDefinition, AttributeTone, NumberFormat } from '../shared/taxonomy';

/**
 * 속성 하나를 화면이 쓸 조각들로 나눕니다.
 *
 * 예전에는 문자열 하나를 돌려줬습니다. 그래서 라벨과 값이 한 덩어리로 붙어
 * "소요 시간(분) 120" 같은 문장이 나왔고, 화면은 그걸 쪼갤 방법이 없었습니다.
 * 이름이 들어갈 자리와 답이 들어갈 자리를 따로 내줍니다.
 */

export interface AttributeDisplay {
  key: string;
  /** 항목 이름. "머무는 시간" */
  label: string;
  /** 답. "2시간쯤". 절대 label을 포함하지 않습니다. */
  value: string;
  /** 그 자체로 뜻이 통하는 한 줄. 요약 줄처럼 이름을 놓을 자리가 없을 때 씁니다. */
  headline: string;
  tone: AttributeTone;
  /**
   * 값이 있는지 여부입니다.
   *
   * 답이 "없음"인 것과 아무도 확인하지 않은 것은 완전히 다릅니다.
   * 앞은 누군가 직접 가서 확인한 정보이고 뒤는 정보가 아닙니다.
   * 좋고 나쁨은 state가 아니라 tone이 나타냅니다.
   */
  state: 'known' | 'unknown';
  /** 요약 줄에 올릴 후보인지. 정의에 없으면 보조로 봅니다. */
  importance: 'primary' | 'secondary';
  groupSlug?: string;
  /**
   * 아무도 확인하지 않았을 때도 회색 줄로 보여줄지.
   *
   * 모른다는 사실 자체가 위험 신호인 항목에만 켭니다. 엘리베이터가 그렇습니다 --
   * 유모차를 끄는 사람에게 "없다"와 "아무도 안 봤다"는 둘 다 나쁜 소식이고,
   * 뒤엣것을 안 보여주면 그 사람은 있다고 여기고 갑니다.
   */
  showWhenUnknown: boolean;
  /** 상세 격자에서 한 칸을 쓸지 한 줄을 다 쓸지. */
  span: 'half' | 'full';
}

export function describeAttribute(place: Place, definition: AttributeDefinition): AttributeDisplay {
  const base = {
    key: definition.key,
    label: definition.label,
    importance: definition.importance ?? ('secondary' as const),
    groupSlug: definition.groupSlug,
    showWhenUnknown: definition.showWhenUnknown === true,
    span: definition.displaySpan ?? defaultSpan(definition),
  };

  const answer = readAnswer(place.attributes[definition.key], definition);
  if (!answer) {
    return { ...base, value: '', headline: definition.label, tone: 'neutral', state: 'unknown' };
  }

  return {
    ...base,
    value: answer.value,
    headline: answer.headline ?? `${definition.label} ${answer.value}`,
    tone: answer.tone,
    state: 'known',
  };
}

/**
 * 값 하나가 화면에서 어떻게 읽히는가.
 *
 * 정정 카드도 이걸 씁니다 -- "무엇 → 무엇"의 양쪽을 지도 시트와 똑같은
 * 말로 그려야 합니다. 두 벌로 두면 같은 값이 화면마다 다르게 읽힙니다.
 */
export interface Answer {
  value: string;
  /** 이름 없이도 읽히는 값이면 그걸 그대로 씁니다. */
  headline?: string;
  tone: AttributeTone;
}

export function readAnswer(raw: unknown, definition: AttributeDefinition): Answer | null {
  if (raw === undefined) return null;

  switch (definition.type) {
    case 'boolean': {
      if (typeof raw !== 'boolean') return null;
      const display = definition.booleanDisplay?.[raw ? 'true' : 'false'];
      const text = display?.text ?? (raw ? '있음' : '없음');
      return {
        value: text,
        headline: `${definition.label} ${text}`,
        tone: display?.tone ?? (raw ? 'positive' : 'neutral'),
      };
    }

    case 'select': {
      if (typeof raw !== 'string') return null;
      const option = definition.options?.find((candidate) => candidate.value === raw);
      // 운영 중 선택지가 빠지면 예전 값이 장소에 남습니다. 코드값을 그대로
      // 보여주느니 아무것도 보여주지 않는 편이 낫습니다.
      if (!option) return null;
      return {
        value: option.shortLabel ?? option.label,
        // 선택지 라벨은 이미 그 자체로 뜻이 통하게 쓰여 있습니다.
        headline: option.label,
        tone: option.tone ?? 'neutral',
      };
    }

    case 'multiselect': {
      if (!Array.isArray(raw)) return null;

      /*
       * 고른 순서가 아니라 정의에 적힌 순서로 늘어놓습니다.
       *
       * 저장된 배열은 사람이 화면에서 누른 순서 그대로입니다. 그걸 그대로
       * 그리면 "3~5세 · 6세 이상 · 0~12개월 · 1~2세"처럼 나이가 뒤죽박죽인
       * 줄이 나옵니다. 읽는 사람은 순서에서 뜻을 찾는데, 여기 순서에는
       * 뜻이 없습니다.
       *
       * 정의의 선택지 순서가 곧 그 속성의 자연스러운 순서입니다 -- 나이대는
       * 어린 쪽부터 적혀 있습니다. 저장은 건드리지 않고 그릴 때만 맞춥니다.
       */
      const chosen = new Set(raw);
      const labels = (definition.options ?? [])
        .filter((option) => chosen.has(option.value))
        .map((option) => option.label);

      if (labels.length === 0) return null;
      // 쉼표는 문장 부호라 나열이 문장처럼 읽힙니다. 가운뎃점이 항목 구분으로 읽힙니다.
      return { value: labels.join(' · '), tone: 'neutral' };
    }

    case 'number':
      if (typeof raw !== 'number') return null;
      return { value: formatNumber(raw, definition.numberFormat), tone: 'neutral' };

    case 'text':
      if (typeof raw !== 'string' || raw === '') return null;
      return { value: raw, tone: 'neutral' };

    default:
      // 정의가 데이터라서 화면이 모르는 타입이 먼저 들어올 수 있습니다.
      return null;
  }
}

function formatNumber(value: number, format: NumberFormat | undefined): string {
  if (format?.style === 'duration' && format.storedUnit === 'minute') {
    return withApproximation(formatDuration(value), format);
  }
  if (format?.style === 'currency') {
    return withApproximation(`£${value}`, format);
  }
  // 화면이 모르는 표현 방식이면 값에 꼬리말만 붙여 조용히 내려앉습니다.
  return withApproximation(`${value}${format?.suffix ?? ''}`, format);
}

function formatDuration(minutes: number): string {
  if (minutes < 60) return `${minutes}분`;

  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest === 0 ? `${hours}시간` : `${hours}시간 ${rest}분`;
}

/** 크라우드소싱 데이터의 120분은 측정값이 아니라 짐작입니다. */
function withApproximation(text: string, format: NumberFormat | undefined): string {
  return format?.approximate ? `${text}쯤` : text;
}

function defaultSpan(definition: AttributeDefinition): 'half' | 'full' {
  // 여러 개를 나열하거나 자유롭게 쓴 값은 길어져서 옆 칸을 밀어냅니다.
  return definition.type === 'multiselect' || definition.type === 'text' ? 'full' : 'half';
}
