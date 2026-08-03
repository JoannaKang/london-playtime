import type { AttributeGroup } from '../shared/taxonomy';
import type { AttributeDisplay } from './describeAttribute';

/**
 * 시트 맨 위 요약 줄에 올릴 항목을 고릅니다.
 *
 * 부모가 시트를 열고 처음 만나는 줄입니다. 추천 이유는 한국어 산문이라
 * 읽는 데 몇 초가 걸리지만 이 줄은 훑는 데 반 초면 됩니다.
 * 급한 사람이 먼저 만나야 하는 건 훑을 수 있는 쪽입니다.
 */

/**
 * 세 개까지만 올립니다.
 * 네 개가 되면 줄이 하나 더 늘고, 세 줄짜리 요약은 이미 요약이 아닙니다.
 */
const DEFAULT_LIMIT = 3;

export function summaryAttributes(
  displays: AttributeDisplay[],
  groups: AttributeGroup[],
  limit: number = DEFAULT_LIMIT,
): AttributeDisplay[] {
  const known = displays.filter((display) => display.state === 'known');
  const ordered = byGroupOrder(known, groups);

  /*
   * 중요 항목으로 먼저 채우고 모자라면 나머지로 메웁니다.
   *
   * 크라우드소싱이라 중요 항목이 하나도 안 채워진 장소가 흔합니다.
   * 그때 요약 줄을 비워두면 화면에 빈 띠만 남으므로, 있는 정보라도 올려
   * 그 자리를 쓰게 합니다.
   */
  const primary = ordered.filter((display) => display.importance === 'primary');
  const rest = ordered.filter((display) => display.importance !== 'primary');

  return [...primary, ...rest].slice(0, limit);
}

/** 묶음 순서를 따르되 묶음 안에서는 원래 순서를 지킵니다. */
function byGroupOrder(displays: AttributeDisplay[], groups: AttributeGroup[]): AttributeDisplay[] {
  const rank = new Map(groups.map((group, index) => [group.slug, index]));
  // 묶음을 모르는 항목은 맨 뒤로 보냅니다.
  const rankOf = (display: AttributeDisplay) => rank.get(display.groupSlug ?? '') ?? groups.length;

  return displays
    .map((display, index) => ({ display, index }))
    .sort((a, b) => rankOf(a.display) - rankOf(b.display) || a.index - b.index)
    .map(({ display }) => display);
}
