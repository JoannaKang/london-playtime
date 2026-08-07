import { render, screen } from '@testing-library/react';
import type { AttributeGroup } from '../shared/taxonomy';
import { AttributeGroups } from './AttributeGroups';
import type { AttributeDisplay } from './describeAttribute';

const groups: AttributeGroup[] = [
  { slug: 'access', label: '들어가기', order: 1, isActive: true },
  { slug: 'care', label: '아이 돌보기', order: 2, isActive: true },
];

describe('모른다는 사실이 신호인 항목', () => {
  it('아무도 확인하지 않았어도 회색 줄로 남는다', () => {
    /*
     * 정의에 showWhenUnknown이 세 곳 붙어 있었는데 이 화면이 안 봐서
     * 아무 일도 하지 않았습니다. 엘리베이터가 그중 하나입니다 -- 유모차를
     * 끄는 사람에게 "없다"와 "아무도 안 봤다"는 둘 다 나쁜 소식인데,
     * 뒤엣것을 안 보여주면 그 사람은 있다고 여기고 갑니다.
     */
    render(
      <AttributeGroups
        displays={[
          display({ key: 'liftAccess', label: '엘리베이터', state: 'unknown', value: '', showWhenUnknown: true, groupSlug: 'access' }),
        ]}
        groups={groups}
      />,
    );

    expect(screen.getByText('엘리베이터')).toBeInTheDocument();
    expect(screen.getByText('아직 몰라요')).toBeInTheDocument();
  });

  it('플래그가 없는 항목은 모르면 그리지 않는다', () => {
    // 안 채운 칸을 다 보여주면 시트가 "모름"으로 가득 찹니다.
    render(
      <AttributeGroups
        displays={[display({ key: 'highChair', state: 'unknown', value: '', groupSlug: 'care' })]}
        groups={groups}
      />,
    );

    expect(screen.queryByText('아직 몰라요')).not.toBeInTheDocument();
  });
});

const display = (overrides: Partial<AttributeDisplay> & { key: string }): AttributeDisplay => ({
  label: overrides.key,
  value: '있음',
  headline: `${overrides.key} 있음`,
  tone: 'neutral',
  state: 'known',
  importance: 'secondary',
  showWhenUnknown: false,
  span: 'half',
  ...overrides,
});

const show = (displays: AttributeDisplay[]) =>
  render(<AttributeGroups displays={displays} groups={groups} />);

describe('AttributeGroups', () => {
  it('묶음 제목과 함께 보여준다', () => {
    show([display({ key: '엘리베이터', groupSlug: 'access' })]);

    expect(screen.getByRole('heading', { name: '들어가기' })).toBeInTheDocument();
  });

  it('이름과 답을 따로 보여준다', () => {
    // 알약 하나에 뭉쳐 있으면 무엇을 말하는 목록인지 알 수 없습니다.
    show([display({ key: 'lift', label: '엘리베이터', value: '있음', groupSlug: 'access' })]);

    expect(screen.getByText('엘리베이터')).toBeInTheDocument();
    expect(screen.getByText('있음')).toBeInTheDocument();
  });

  it('묶음 순서를 따른다', () => {
    show([
      display({ key: 'a', groupSlug: 'care' }),
      display({ key: 'b', groupSlug: 'access' }),
    ]);

    const titles = screen.getAllByRole('heading').map((heading) => heading.textContent);
    expect(titles).toEqual(['들어가기', '아이 돌보기']);
  });

  it('속한 항목이 없는 묶음은 제목도 그리지 않는다', () => {
    // 빈 제목은 정보가 아니라 잡음입니다.
    show([display({ key: 'a', groupSlug: 'access' })]);

    expect(screen.queryByRole('heading', { name: '아이 돌보기' })).not.toBeInTheDocument();
  });

  it('아무도 확인하지 않은 항목은 그리지 않는다', () => {
    show([display({ key: 'unknown', label: '하이체어', state: 'unknown', groupSlug: 'care' })]);

    expect(screen.queryByText('하이체어')).not.toBeInTheDocument();
  });

  it('보여줄 게 하나도 없으면 아무것도 그리지 않는다', () => {
    const { container } = show([display({ key: 'a', state: 'unknown' })]);

    expect(container).toBeEmptyDOMElement();
  });

  it('긴 값은 묶음 안에서 뒤로 보낸다', () => {
    show([
      display({ key: 'ages', label: '적합 연령', span: 'full', groupSlug: 'care' }),
      display({ key: 'table', label: '기저귀 갈이대', groupSlug: 'care' }),
    ]);

    // 자기 줄을 쓰는 항목이 중간에 끼면 격자에 빈 칸이 생깁니다.
    const labels = screen.getAllByRole('term').map((term) => term.textContent);
    expect(labels).toEqual(['기저귀 갈이대', '적합 연령']);
  });

  it('화면이 모르는 묶음의 항목도 사라지지 않는다', () => {
    // 정의가 데이터라서 화면보다 먼저 새 묶음이 들어올 수 있습니다.
    show([display({ key: 'orphan', label: '새 항목', groupSlug: 'unknown-group' })]);

    expect(screen.getByText('새 항목')).toBeInTheDocument();
  });
});
