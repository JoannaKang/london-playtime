/*
 * 카테고리마다 묶음이 몇 칸씩 차는지 세어 표로 찍습니다.
 *
 * 이 표는 원래 인수인계 문서에 손으로 적혀 있었습니다. 속성을 하나 더하는
 * 순간 조용히 거짓말이 되는 종류의 숫자라 -- "실제로 돌려 센 값"이라고 적혀
 * 있었지만 정작 다시 돌려볼 방법이 없었습니다. 돌려 센 값이면 문서가 아니라
 * 스크립트여야 합니다.
 *
 *   npm run groups
 *
 * 빈 묶음은 제목 자체가 화면에 안 뜬다는 뜻입니다. 공원에 「들어가는 길」이
 * 없으면 "유모차 밀고 갈 만한가"에 답할 자리가 아예 없습니다.
 *
 * ---- 시드를 읽는다는 것 ----
 *
 * 진실의 출처는 DB입니다. 여기서는 `INITIAL_*` 시드를 읽으므로, 운영 중에
 * 대시보드로 속성을 고쳤다면 그 변화는 안 보입니다. 새 속성을 어디에 넣을지
 * 정하는 용도로는 시드로 충분하고, 이 스크립트에 Supabase 설정을 물리면
 * 키 없이는 못 돌리는 도구가 됩니다.
 */
import { attributesForCategory } from '../src/shared/attributesForCategory.js';
import {
  INITIAL_ATTRIBUTES,
  INITIAL_ATTRIBUTE_GROUPS,
  INITIAL_CATEGORIES,
} from '../src/shared/taxonomy.js';

const groups = INITIAL_ATTRIBUTE_GROUPS.filter((group) => group.isActive).sort(
  (a, b) => a.order - b.order,
);
const categories = INITIAL_CATEGORIES.filter((category) => category.isActive).sort(
  (a, b) => a.order - b.order,
);

const header = ['카테고리', ...groups.map((group) => group.label), 'primary'];
const rows = categories.map((category) => {
  const mine = attributesForCategory(INITIAL_ATTRIBUTES, category.slug);
  const counts = groups.map((group) => mine.filter((a) => a.groupSlug === group.slug).length);
  const primary = mine.filter((a) => a.importance === 'primary').length;
  return { label: category.label, counts, primary };
});

const table = [
  `| ${header.join(' | ')} |`,
  `| ${header.map(() => '---').join(' | ')} |`,
  ...rows.map((row) => `| ${[row.label, ...row.counts, row.primary].join(' | ')} |`),
];
console.log(table.join('\n'));

/*
 * 빈칸만 따로 다시 말합니다.
 *
 * 표에서 0을 눈으로 찾으라고 하면 못 찾습니다 -- 처음에 이 표를 손으로 적을
 * 때도 굵게 칠해두고서야 보였습니다.
 */
const holes = rows.flatMap((row) =>
  row.counts.flatMap((count, i) => (count === 0 ? [`${row.label} — ${groups[i].label}`] : [])),
);

console.log(
  holes.length === 0
    ? '\n빈 묶음 없음.'
    : `\n빈 묶음 ${holes.length}개 (제목이 아예 안 뜹니다):\n${holes.map((h) => `  - ${h}`).join('\n')}`,
);

/*
 * primary는 제출 폼에서 먼저 보여줄 질문입니다.
 *
 * 늘어나면 화면보다 익명 제출 폼이 먼저 길어지고, 길어지면 아무도 안 채웁니다.
 * 상한 4는 시트 요약 알약이 있던 시절의 3에서 한 번 올린 값입니다.
 */
const tooMany = rows.filter((row) => row.primary > 4);
if (tooMany.length > 0) {
  console.log(
    `\n먼저 보여줄 질문이 4개를 넘는 카테고리: ${tooMany.map((r) => `${r.label}(${r.primary})`).join(', ')}`,
  );
}
