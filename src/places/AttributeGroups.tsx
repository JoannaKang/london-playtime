import type { AttributeGroup } from '../shared/taxonomy';
import type { AttributeDisplay } from './describeAttribute';
import './AttributeGroups.css';

export interface AttributeGroupsProps {
  displays: AttributeDisplay[];
  groups: AttributeGroup[];
}

/**
 * 시설 정보를 묶어서 보여줍니다.
 *
 * 알약을 늘어놓던 방식이 실패한 건 주어가 없어서였습니다. "엘리베이터 있음",
 * "기저귀 갈이대", "소요 시간(분) 120"이 문법도 제각각인데 생김새는 똑같아서
 * 무엇을 말하는 목록인지 알 수 없었습니다.
 *
 * 이름을 위에, 답을 아래에 두면 훑을 때 이름 열이 세로로 정렬돼
 * 눈이 따라 내려갈 수 있습니다.
 */
export function AttributeGroups({ displays, groups }: AttributeGroupsProps) {
  const known = displays.filter((display) => display.state === 'known');
  if (known.length === 0) return null;

  const sections = groups
    .map((group) => ({ group, items: itemsOf(known, group.slug) }))
    // 빈 묶음의 제목은 정보가 아니라 잡음입니다.
    .filter(({ items }) => items.length > 0);

  // 화면이 모르는 묶음에 속한 항목도 사라지지 않게 맨 뒤에 모읍니다.
  const orphans = known.filter((display) => !groups.some((g) => g.slug === display.groupSlug));

  return (
    <div className="attribute-groups">
      {sections.map(({ group, items }) => (
        <section key={group.slug} className="attribute-group" aria-labelledby={`group-${group.slug}`}>
          <h3 id={`group-${group.slug}`} className="attribute-group__title">
            {group.label}
          </h3>
          <AttributeGrid items={items} />
        </section>
      ))}

      {orphans.length > 0 && (
        <section className="attribute-group">
          <AttributeGrid items={orphans} />
        </section>
      )}
    </div>
  );
}

/**
 * 이름과 답의 짝이라 dl로 그립니다. 눈으로 보는 구조와 화면 낭독으로
 * 듣는 구조가 같아야 합니다.
 */
function AttributeGrid({ items }: { items: AttributeDisplay[] }) {
  /*
   * tone을 여기서는 그리지 않습니다. 값마다 무게가 다른 것은 맞지만, 그
   * 차이를 밑줄 하나로 말하려 했더니 "왜 저것만 다르지"를 먼저 묻게 됐습니다.
   * 정의의 tone은 그대로 있고 승인 카드가 씁니다.
   */
  return (
    <dl className="attribute-grid">
      {items.map((item) => (
        <div
          key={item.key}
          className={`attribute-grid__cell attribute-grid__cell--${item.span}`}
        >
          <dt className="attribute-grid__label">{item.label}</dt>
          <dd className="attribute-grid__value">{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** 긴 값은 자기 줄을 쓰므로 묶음 안에서 뒤로 보냅니다. */
function itemsOf(displays: AttributeDisplay[], groupSlug: string): AttributeDisplay[] {
  const members = displays.filter((display) => display.groupSlug === groupSlug);

  return [
    ...members.filter((display) => display.span === 'half'),
    ...members.filter((display) => display.span === 'full'),
  ];
}
