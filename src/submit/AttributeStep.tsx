import { useState, type ReactNode } from 'react';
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
 * 처음 보이는 질문은 서넛입니다. 나머지는 접어둡니다.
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
  /**
   * 어느 칸이 왜 막고 있는지. AttributeDefinition.key로 찾습니다.
   *
   * 접힌 칸이 막고 있으면 접힌 채로 두지 않습니다 -- 붉은 글씨가 「더 자세히
   * 알려주기」 뒤에 숨으면, 버튼 위 요약 줄이 있지도 않은 칸을 가리킵니다.
   */
  errors?: Record<string, string>;
  /** 이 칸들이 무엇인지. 신규 제출 말고 다른 화면도 이 목록을 씁니다. */
  title?: string;
  guide?: ReactNode;
  /**
   * 보조 속성을 펼친 채로 시작할지.
   *
   * 신규 제출에서는 접어둡니다 -- 처음 보는 사람에게 열 개를 다 보이면
   * 아무도 끝까지 안 채웁니다. 반대로 정정하러 온 사람은 고칠 그 한 칸을
   * 찾으러 온 것이라, 접혀 있으면 못 찾고 나갑니다.
   */
  defaultExpanded?: boolean;
}

export function AttributeStep({
  definitions,
  categorySlug,
  values,
  onChange,
  errors = {},
  title = '부모가 궁금해할 것',
  guide,
  defaultExpanded = false,
}: AttributeStepProps) {
  const [expanded, setExpanded] = useState(defaultExpanded);

  const scoped = attributesForCategory(definitions, categorySlug);
  // 접힌 자리에 막고 있는 칸이 있으면 펴 둡니다. 사용자가 접었더라도요 --
  // 여기서 접힌 채로 두면 고칠 방법이 화면에 없습니다.
  const hidden = scoped.some(
    (definition) => definition.importance !== 'primary' && errors[definition.key],
  );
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
        error={errors[definition.key]}
      />
    </li>
  );

  return (
    <section className="attr-step">
      <h2 className="attr-step__title">{title}</h2>

      {/*
        카테고리에 붙은 속성이 하나도 없을 수 있습니다. 카테고리는 운영 중에
        늘어나므로 속성을 아직 안 이은 새 분류가 반드시 생깁니다. 그때 제목도
        없는 흰 화면에 버튼만 남으면 고장 난 것으로 보입니다.
      */}
      {scoped.length === 0 ? (
        <p className="attr-step__guide">이 분류는 더 물을 게 없어요. 그대로 넘어가시면 돼요.</p>
      ) : (
        <>
          <p className="attr-step__guide">
            {guide ?? (
              <>
                직접 본 것만 골라주세요. 확실하지 않으면 <b>모름</b>이 맞습니다.
                <br />
                빈칸도 정보예요.
              </>
            )}
          </p>

          <ul className="attr-step__list">{primary.map(field)}</ul>

          {secondary.length > 0 && (
            <>
              {/* 펼친 목록을 버튼 위에 둡니다. 누른 자리가 움직이지 않아야 합니다. */}
              {(expanded || hidden) && (
                <ul className="attr-step__list" id="attr-step-secondary">
                  {secondary.map(field)}
                </ul>
              )}
              {/*
                버튼을 없애지 않고 글자만 바꿉니다. 사라지면 키보드 포커스가
                갈 곳을 잃고 body로 떨어져서, 탭 위치를 처음부터 다시
                찾아야 합니다. 되접을 방법도 없어집니다.
              */}
              <button
                type="button"
                className="attr-step__more"
                aria-expanded={expanded || hidden}
                aria-controls="attr-step-secondary"
                onClick={() => setExpanded((open) => !open)}
                // 막고 있는 칸이 그 안에 있으면 다시 접지 못합니다.
                disabled={hidden}
              >
                {expanded || hidden ? '접기' : `더 자세히 알려주기 (${secondary.length}개)`}
              </button>
            </>
          )}
        </>
      )}
    </section>
  );
}
