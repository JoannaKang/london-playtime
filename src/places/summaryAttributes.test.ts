import type { AttributeGroup } from '../shared/taxonomy';
import type { AttributeDisplay } from './describeAttribute';
import { summaryAttributes } from './summaryAttributes';

const groups: AttributeGroup[] = [
  { slug: 'access', label: '들어가기', order: 1, isActive: true },
  { slug: 'care', label: '아이 돌보기', order: 2, isActive: true },
  { slug: 'plan', label: '가기 전에', order: 3, isActive: true },
];

const display = (overrides: Partial<AttributeDisplay> & { key: string }): AttributeDisplay => ({
  label: overrides.key,
  value: '있음',
  headline: `${overrides.key} 있음`,
  tone: 'neutral',
  state: 'known',
  importance: 'secondary',
  span: 'half',
  ...overrides,
});

const keysOf = (displays: AttributeDisplay[]) => displays.map((item) => item.key);

describe('summaryAttributes', () => {
  it('중요 항목을 먼저 올린다', () => {
    const result = summaryAttributes(
      [
        display({ key: 'b', groupSlug: 'care' }),
        display({ key: 'a', groupSlug: 'care', importance: 'primary' }),
      ],
      groups,
    );

    expect(keysOf(result)[0]).toBe('a');
  });

  it('중요 항목이 모자라면 나머지로 메운다', () => {
    // 중요 항목이 하나도 안 채워진 장소가 흔합니다. 그때 줄을 비워두면
    // 화면에 빈 띠만 남습니다.
    const result = summaryAttributes(
      [display({ key: 'a' }), display({ key: 'b' }), display({ key: 'c' })],
      groups,
    );

    expect(result).toHaveLength(3);
  });

  it('세 개를 넘기지 않는다', () => {
    const many = ['a', 'b', 'c', 'd', 'e'].map((key) => display({ key, importance: 'primary' }));

    expect(summaryAttributes(many, groups)).toHaveLength(3);
  });

  it('묶음 순서를 따른다', () => {
    const result = summaryAttributes(
      [
        display({ key: 'plan', groupSlug: 'plan', importance: 'primary' }),
        display({ key: 'access', groupSlug: 'access', importance: 'primary' }),
        display({ key: 'care', groupSlug: 'care', importance: 'primary' }),
      ],
      groups,
    );

    // 못 들어가면 나머지가 무의미하므로 들어가기가 먼저입니다.
    expect(keysOf(result)).toEqual(['access', 'care', 'plan']);
  });

  it('같은 묶음 안에서는 받은 순서를 지킨다', () => {
    const result = summaryAttributes(
      [
        display({ key: 'first', groupSlug: 'care' }),
        display({ key: 'second', groupSlug: 'care' }),
      ],
      groups,
    );

    expect(keysOf(result)).toEqual(['first', 'second']);
  });

  it('아무도 확인하지 않은 항목은 올리지 않는다', () => {
    const result = summaryAttributes(
      [display({ key: 'unknown', state: 'unknown', importance: 'primary' }), display({ key: 'known' })],
      groups,
    );

    expect(keysOf(result)).toEqual(['known']);
  });

  it('묶음을 모르는 항목은 맨 뒤로 보낸다', () => {
    // 화면이 모르는 묶음이 데이터에 먼저 들어와도 순서만 밀릴 뿐 사라지지 않습니다.
    const result = summaryAttributes(
      [display({ key: 'orphan' }), display({ key: 'access', groupSlug: 'access' })],
      groups,
    );

    expect(keysOf(result)).toEqual(['access', 'orphan']);
  });

  it('보여줄 게 없으면 빈 목록이다', () => {
    expect(summaryAttributes([display({ key: 'a', state: 'unknown' })], groups)).toEqual([]);
  });
});
