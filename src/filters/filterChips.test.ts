import { filterChipsForCategories } from './filterChips';
import { INITIAL_ATTRIBUTES, INITIAL_CATEGORIES } from '../shared/taxonomy';

const labelsFor = (...slugs: string[]) =>
  filterChipsForCategories(INITIAL_ATTRIBUTES, slugs).map((chip) => chip.label);

describe('filterChipsForCategories', () => {
  it('카페·레스토랑에는 에어컨과 단체모임을 준다', () => {
    for (const slug of ['cafe', 'restaurant']) {
      expect(labelsFor(slug).sort(), slug).toEqual(['단체모임 가능', '에어컨']);
    }
  });

  it('공원에는 모래놀이와 물놀이를 준다', () => {
    // 여덟 분류 중 지도에 제일 많고(19곳) 유일하게 한 화면에 안 들어옵니다.
    // 속성으로 좁히는 것이 실제로 쓸모 있는지는 여기서 갈립니다.
    expect(labelsFor('park').sort()).toEqual(['모래놀이', '물놀이'].sort());
  });

  it('실내 분류에는 에어컨만 준다', () => {
    for (const slug of ['museum', 'class', 'indoorplay', 'library', 'shopping']) {
      expect(labelsFor(slug), slug).toEqual(['에어컨']);
    }
  });

  it('「전체」에서는 아무것도 안 그린다', () => {
    /*
     * 첫 화면이 이 상태입니다. 아무것도 안 고른 사람에게까지 띠를 두껍게
     * 하면 지도를 가장 많이 잃는 순간에 가장 많이 가립니다. 줄이 나타나는
     * 것 자체가 「지금 좁혀져 있다」는 신호이기도 합니다.
     */
    expect(filterChipsForCategories(INITIAL_ATTRIBUTES, [])).toEqual([]);
  });

  it('여럿을 고르면 모두에 걸린 것만 남는다', () => {
    // 카페+뮤지엄은 에어컨이 겹칩니다. 단체모임은 뮤지엄에 없으니 빠집니다.
    expect(labelsFor('cafe', 'museum')).toEqual(['에어컨']);
  });

  it('겹치는 것이 없으면 줄이 통째로 비었다', () => {
    /*
     * 합집합으로 그리면 여기서 사고가 납니다. 카페+공원에 「모래놀이」를
     * 띄우고 그걸 누르면 카페 핀이 전부 사라지는데, 카페에는 모래놀이를
     * 묻지도 않았습니다. 사용자는 「카페에 모래놀이 있는 곳이 없구나」로
     * 읽고, 화면에는 그게 아니라는 단서가 없습니다.
     */
    expect(labelsFor('cafe', 'park')).toEqual([]);
  });

  it('값까지 함께 알려준다', () => {
    // 「유모차 여러 대」는 선택지가 셋이라 어느 값이 칩인지가 필요합니다.
    const chips = filterChipsForCategories(INITIAL_ATTRIBUTES, ['cafe']);

    expect(chips).toEqual(
      expect.arrayContaining([
        {
          id: 'groupTable:roomy',
          attributeKey: 'groupTable',
          value: 'roomy',
          label: '단체모임 가능',
        },
        {
          id: 'airConditioning:true',
          attributeKey: 'airConditioning',
          value: true,
          label: '에어컨',
        },
      ]),
    );
  });
});

describe('칩 줄의 폭 예산', () => {
  /*
   * 속성 줄은 **가로 스크롤하지 않습니다.**
   *
   * 카테고리 줄은 여덟 개짜리 고정 목록이라 미는 것이 자연스럽습니다.
   * 목록이 안 바뀌니 배울 수 있고, 마스크 페이드가 「옆에 더 있다」고
   * 말해줍니다. 속성 줄은 그 조건을 하나도 안 갖습니다 -- 방금 나타났고,
   * 카테고리마다 다르고, 카테고리를 바꾸면 또 바뀝니다. 배울 수 없는 줄에서
   * 반쯤 잘린 칩은 목록이 아니라 고장으로 읽힙니다.
   *
   * 375px 화면에서 좌우 여백을 뺀 343px이 상한입니다. 아래 숫자는 목업을
   * 실제로 렌더해서 잰 값에서 거꾸로 맞춘 어림이고(에어컨+단체모임 = 285px),
   * **이걸로 통과했다고 안심하지 마세요.** 진짜 확인은 375px 스크린샷입니다.
   * 여기서 막으려는 것은 항목 이름을 그대로 옮겨 적는 실수입니다.
   */
  const BUDGET = 343;
  const width = (label: string) => 32 + 18 + label.length * 15;

  it('어느 카테고리에서도 한 줄에 들어간다', () => {
    for (const category of INITIAL_CATEGORIES) {
      const labels = labelsFor(category.slug);
      if (labels.length === 0) continue;

      const total = labels.reduce((sum, label) => sum + width(label), 0) + (labels.length - 1) * 8;
      expect(total, `${category.slug}: ${labels.join(' / ')}`).toBeLessThanOrEqual(BUDGET);
    }
  });
});
