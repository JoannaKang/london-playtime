import { attributesForCategory } from '../src/shared/attributesForCategory';
import type { AttributeDefinition, Category } from '../src/shared/taxonomy';

/**
 * 시트의 열 이름을 정의에서 뽑아냅니다.
 *
 * 손으로 관리하면 속성을 추가했을 때 시트만 옛날 그대로 남습니다.
 * 정의를 바꾸면 템플릿이 따라오게 해서 둘이 어긋날 수 없게 합니다.
 */

/** 어느 카테고리든 필요한 열. id는 비워두면 이름에서 자동으로 만듭니다. */
export const CORE_COLUMNS = [
  'name',
  'address',
  'lat',
  'lng',
  'category',
  'summary',
  'tags',
  'photoUrl',
  'photoAlt',
  'id',
] as const;

export function buildHeader(attributes: AttributeDefinition[]): string[] {
  const attributeKeys = attributes
    .filter((attribute) => attribute.isActive)
    .sort((a, b) => a.order - b.order)
    .map((attribute) => attribute.key);

  return [...CORE_COLUMNS, ...attributeKeys];
}

/** 어느 칸에 무엇을 쓰는지 사람이 읽을 안내서. 시트 옆에 두고 봅니다. */
export function buildColumnGuide(categories: Category[], attributes: AttributeDefinition[]): string {
  const lines = [
    '# 장소 시트 작성 안내',
    '',
    '이 문서는 `npm run template:places`로 자동 생성됩니다. 직접 고치지 마세요.',
    '',
    '## 기본 열',
    '',
    '| 열 | 설명 |',
    '| --- | --- |',
    '| name | 장소 이름. 구글 지도와 같게 영문 원본으로 씁니다. |',
    '| address | 주소. 영문 원본으로 씁니다. |',
    '| lat / lng | 위도, 경도. 구글 지도에서 위치를 길게 누르면 나옵니다. |',
    `| category | ${categories.map((category) => category.label).join(' / ')} |`,
    '| summary | 추천 이유. 한국어로 씁니다. |',
    '| tags | 자유 꼬리표. 여러 개면 세로줄(\\|)로 나눕니다. |',
    '| photoUrl / photoAlt | 사진 주소와 설명. 없으면 비워둡니다. |',
    '| id | 비워두면 이름에서 자동으로 만듭니다. |',
    '',
    '## 속성 열',
    '',
    '**모르는 칸은 비워두세요.** 빈 칸은 오류가 아니라 "모름"입니다.',
    '',
    '| 열 | 이름 | 쓰는 값 | 해당 카테고리 |',
    '| --- | --- | --- | --- |',
  ];

  for (const attribute of attributes.filter((attribute) => attribute.isActive)) {
    lines.push(
      `| ${attribute.key} | ${attribute.label} | ${describeValues(attribute)} | ${describeScope(attribute, categories)} |`,
    );
  }

  return `${lines.join('\n')}\n`;
}

function describeValues(attribute: AttributeDefinition): string {
  if (attribute.options) {
    return attribute.options.map((option) => option.label).join(' / ');
  }
  if (attribute.type === 'boolean') return 'Y 또는 N';
  if (attribute.type === 'number') return '숫자';
  return '자유 입력';
}

function describeScope(attribute: AttributeDefinition, categories: Category[]): string {
  if (attribute.categorySlugs.length === 0) return '전체';

  return categories
    .filter((category) => attributesForCategory([attribute], category.slug).length > 0)
    .map((category) => category.label)
    .join(', ');
}
