import { useState } from 'react';
import type { AttributeValue } from '../shared/attributeValue';
import { attributesForCategory } from '../shared/attributesForCategory';
import type { AttributeDefinition } from '../shared/taxonomy';
import { AttributeField } from './AttributeField';
import './AttributeStep.css';

/**
 * 부모가 궁금해할 것을 묻는 단계. 전부 선택입니다.
 *
 * 속성이 열 개가 넘는데 다 물으면 아무도 끝까지 채우지 않습니다. 그렇다고
 * 줄이면 정작 필요한 정보가 안 들어옵니다. 정의가 이 문제를 이미 풀어놨습니다.
 * categorySlugs로 거르고 importance로 한 번 더 거르면 어느 카테고리든
 * 처음 보이는 질문은 세 개입니다. 나머지는 접어둡니다.
 *
 * "모름"이 부끄러운 답이 아니라고 먼저 말해두는 것이 이 화면에서 데이터 품질에
 * 가장 크게 기여합니다. 그 말이 없으면 사람들은 빈칸을 남기기 싫어서 추측으로
 * 채웁니다. 추측으로 채운 "하이체어 있음"은 아이를 데리고 헛걸음하게 만듭니다.
 */

export interface AttributeStepProps {
  /** 전체 정의. 카테고리에 맞는 것만 이 안에서 골라냅니다. */
  definitions: AttributeDefinition[];
  categorySlug: string;
  /** 아직 검증 전이라 무엇이든 들어 있을 수 있습니다. 좁히는 일은 각 칸이 합니다. */
  values: Record<string, unknown>;
  onChange: (values: Record<string, unknown>) => void;
}

export function AttributeStep({
  definitions,
  categorySlug,
  values,
  onChange,
}: AttributeStepProps) {
  const [expanded, setExpanded] = useState(false);

  const scoped = attributesForCategory(definitions, categorySlug);
  // 정의에 importance가 없으면 보조로 봅니다. 먼저 보여줄 것은 명시적으로 고릅니다.
  const primary = scoped.filter((definition) => definition.importance === 'primary');
  const secondary = scoped.filter((definition) => definition.importance !== 'primary');

  const update = (key: string, value: AttributeValue | undefined) => {
    const next = { ...values };
    // "모름"은 값이 아니라 키가 없는 상태입니다. undefined를 넣어두면
    // 나중에 Object.keys에 잡혀서 답한 것처럼 세어집니다.
    if (value === undefined) delete next[key];
    else next[key] = value;
    onChange(next);
  };

  const field = (definition: AttributeDefinition) => (
    <li key={definition.key} className="attr-step__item">
      <AttributeField
        definition={definition}
        value={values[definition.key]}
        onChange={(value) => update(definition.key, value)}
      />
    </li>
  );

  // 카테고리에 붙은 속성이 하나도 없으면 물을 것이 없습니다.
  // 빈 제목과 안내문만 남기면 무언가 잘못된 것처럼 보입니다.
  if (scoped.length === 0) return null;

  return (
    <section className="attr-step">
      <h2 className="attr-step__title">부모가 궁금해할 것</h2>
      <p className="attr-step__guide">
        직접 본 것만 골라주세요. 확실하지 않으면 <b>모름</b>이 맞습니다.
        <br />
        빈칸도 정보예요.
      </p>

      <ul className="attr-step__list">{primary.map(field)}</ul>

      {secondary.length > 0 &&
        (expanded ? (
          <ul className="attr-step__list">{secondary.map(field)}</ul>
        ) : (
          <button type="button" className="attr-step__more" onClick={() => setExpanded(true)}>
            더 자세히 알려주기 ({secondary.length}개)
          </button>
        ))}
    </section>
  );
}
