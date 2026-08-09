import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { AttributeValue } from '../shared/attributeValue';
import { INITIAL_ATTRIBUTES, INITIAL_CATEGORIES } from '../shared/taxonomy';
import { AttributeStep } from './AttributeStep';

const setup = (categorySlug: string, values: Record<string, AttributeValue> = {}) => {
  const onChange = vi.fn();
  render(
    <AttributeStep
      definitions={INITIAL_ATTRIBUTES}
      categorySlug={categorySlug}
      values={values}
      onChange={onChange}
    />,
  );
  return onChange;
};

/** 접히지 않고 지금 보이는 질문의 이름들입니다. */
const visibleQuestions = () =>
  Array.from(document.querySelectorAll('.attr-step__item')).map(
    (item) => item.querySelector('label, .bool-field__label, .choice-field__label')?.textContent,
  );

describe('AttributeStep', () => {
  it('어느 카테고리든 처음 보이는 질문은 서너 개다', () => {
    // 속성이 열 개가 넘는데 다 물으면 아무도 끝까지 채우지 않습니다.
    // 넷까지는 허용합니다 — 공원은 모래놀이와 물놀이가 둘 다 앞에 옵니다.
    //
    // 실내놀이터·식당·카페가 다섯입니다. 왜 넘겼는지는 taxonomy.test.ts의
    // OVER_BUDGET 주석에 있습니다. 두 곳에 같은 사정을 적으면 한쪽만
    // 고쳐질 때 서로 어긋나므로, 이유는 한 곳에만 둡니다.
    const allowed = new Map([
      ['indoorplay', 5],
      ['restaurant', 5],
      ['cafe', 5],
    ]);

    for (const category of INITIAL_CATEGORIES) {
      const { unmount } = render(
        <AttributeStep
          definitions={INITIAL_ATTRIBUTES}
          categorySlug={category.slug}
          values={{}}
          onChange={vi.fn()}
        />,
      );

      const shown = visibleQuestions().length;
      expect(shown, `${category.label}에서`).toBeGreaterThanOrEqual(3);
      expect(shown, `${category.label}에서`).toBeLessThanOrEqual(allowed.get(category.slug) ?? 4);
      unmount();
    }
  });

  it('카테고리에 맞는 질문만 보여준다', () => {
    setup('museum');

    // 하이체어는 식당·카페 것이고 뮤지엄에는 엘리베이터가 중요합니다.
    expect(screen.getByText('엘리베이터')).toBeInTheDocument();
    expect(screen.queryByText('하이체어')).not.toBeInTheDocument();
  });

  it('나머지는 접어두고 몇 개인지 알려준다', async () => {
    setup('cafe');

    const more = screen.getByRole('button', { name: /더 자세히 알려주기/ });
    expect(more).toHaveTextContent(/\(\d+개\)/);
    expect(more).toHaveAttribute('aria-expanded', 'false');

    await userEvent.click(more);

    expect(visibleQuestions().length).toBeGreaterThan(3);
    expect(screen.getByRole('button', { name: '접기' })).toHaveAttribute('aria-expanded', 'true');
  });

  it('펼친 뒤에도 버튼이 사라지지 않아 되접을 수 있다', async () => {
    setup('cafe');
    // 접힌 상태의 개수를 세어둡니다. 숫자를 적어두면 속성이 하나 늘 때마다
    // 되접기와 무관한 이유로 이 테스트가 깨집니다.
    const folded = visibleQuestions().length;
    const more = screen.getByRole('button', { name: /더 자세히 알려주기/ });

    await userEvent.click(more);
    // 버튼이 사라지면 키보드 포커스가 body로 떨어져 탭 위치를 처음부터
    // 다시 찾아야 합니다. 되접을 방법도 없어집니다.
    expect(more).toHaveFocus();

    await userEvent.click(screen.getByRole('button', { name: '접기' }));
    expect(visibleQuestions()).toHaveLength(folded);
  });

  it('모름이 부끄러운 답이 아니라고 먼저 말한다', () => {
    setup('cafe');

    // 이 말이 없으면 사람들은 빈칸을 남기기 싫어서 추측으로 채웁니다.
    // 추측으로 채운 "하이체어 있음"은 아이를 데리고 헛걸음하게 만듭니다.
    expect(screen.getByText(/직접 본 것만 골라주세요/)).toBeInTheDocument();
    expect(screen.getByText(/빈칸도 정보예요/)).toBeInTheDocument();
  });

  it('고른 답을 값 묶음에 담아 올린다', async () => {
    const onChange = setup('museum', { freeAdmission: true });

    const group = screen.getByRole('radiogroup', { name: '기저귀 갈이대' });
    await userEvent.click(within(group).getByRole('radio', { name: '있음' }));

    // 이미 답한 것을 지우지 않고 더합니다.
    expect(onChange).toHaveBeenCalledWith({ freeAdmission: true, changingTable: true });
  });

  it('모름으로 되돌리면 키를 통째로 뺀다', async () => {
    const onChange = setup('museum', { changingTable: false, freeAdmission: true });

    // 한 화면에 "모름"이 여럿이라 어느 질문의 것인지 지정해야 합니다.
    const group = screen.getByRole('radiogroup', { name: '기저귀 갈이대' });
    await userEvent.click(within(group).getByRole('radio', { name: '모름' }));

    // undefined를 넣어두면 나중에 Object.keys에 잡혀 답한 것처럼 세어집니다.
    const next = onChange.mock.calls[0][0];
    expect(next).not.toHaveProperty('changingTable');
    expect(next).toEqual({ freeAdmission: true });
  });

  it('모르는 카테고리에도 공통 질문은 보여준다', () => {
    setup('아직-없는-카테고리');

    // categorySlugs가 빈 속성은 모든 카테고리에 붙습니다. 운영자가 카테고리를
    // 새로 만들었는데 속성을 아직 안 이었다고 해서 아무것도 못 묻게 되면 안 됩니다.
    expect(screen.getByText('기저귀 갈이대')).toBeInTheDocument();
  });

  it('물을 것이 하나도 없어도 화면이 비지 않는다', () => {
    render(<AttributeStep definitions={[]} categorySlug="cafe" values={{}} onChange={vi.fn()} />);

    // 카테고리는 운영 중에 늘어나므로 속성을 아직 안 이은 새 분류가 반드시
    // 생깁니다. 그때 제목도 없는 흰 화면에 버튼만 남으면 고장 난 것으로 보입니다.
    expect(screen.getByRole('heading', { name: '부모가 궁금해할 것' })).toBeInTheDocument();
    expect(screen.getByText(/더 물을 게 없어요/)).toBeInTheDocument();
  });

  it('중요도가 정해지지 않은 속성은 접힌 쪽으로 보낸다', () => {
    const unranked = INITIAL_ATTRIBUTES.map((definition) =>
      definition.importance === 'primary' ? { ...definition, importance: undefined } : definition,
    );
    render(
      <AttributeStep
        definitions={unranked}
        categorySlug="cafe"
        values={{}}
        onChange={vi.fn()}
      />,
    );

    // 먼저 보여줄 것은 명시적으로 고릅니다. 정의가 말하지 않으면 앞에 세우지 않습니다.
    expect(visibleQuestions()).toHaveLength(0);
    expect(screen.getByRole('button', { name: /더 자세히 알려주기/ })).toBeInTheDocument();
  });

  it('부르는 쪽이 제목과 안내를 바꿀 수 있다', () => {
    render(
      <AttributeStep
        definitions={INITIAL_ATTRIBUTES}
        categorySlug="cafe"
        values={{}}
        onChange={vi.fn()}
        title="지금 올라와 있는 내용"
        guide="달라진 것만 바꿔주세요."
      />,
    );

    /*
     * 이 목록을 신규 제출만 쓰는 것이 아닙니다. 정정 화면에서 "빈칸도
     * 정보예요"는 뜻이 안 통합니다 -- 거기서는 이미 채워진 값을 고치는
     * 중이니까요.
     */
    expect(screen.getByRole('heading', { name: '지금 올라와 있는 내용' })).toBeInTheDocument();
    expect(screen.getByText('달라진 것만 바꿔주세요.')).toBeInTheDocument();
    expect(screen.queryByText(/빈칸도 정보예요/)).not.toBeInTheDocument();
  });

  it('안 주면 신규 제출용 문구를 그대로 쓴다', () => {
    render(
      <AttributeStep
        definitions={INITIAL_ATTRIBUTES}
        categorySlug="cafe"
        values={{}}
        onChange={vi.fn()}
      />,
    );

    expect(screen.getByRole('heading', { name: '부모가 궁금해할 것' })).toBeInTheDocument();
    expect(screen.getByText(/빈칸도 정보예요/)).toBeInTheDocument();
  });

  it('펼친 채로 시작할 수 있다', () => {
    const before = (() => {
      render(
        <AttributeStep
          definitions={INITIAL_ATTRIBUTES}
          categorySlug="cafe"
          values={{}}
          onChange={vi.fn()}
        />,
      );
      return visibleQuestions().length;
    })();

    cleanup();
    render(
      <AttributeStep
        definitions={INITIAL_ATTRIBUTES}
        categorySlug="cafe"
        values={{}}
        onChange={vi.fn()}
        defaultExpanded
      />,
    );

    /*
     * 정정하러 온 사람은 고칠 그 한 칸을 찾으러 온 것입니다. 접혀 있으면
     * 못 찾고 나갑니다. 반대로 처음 보는 사람에게 열 개를 다 보이면 아무도
     * 끝까지 안 채웁니다 -- 그래서 기본값이 아니라 고를 수 있게 둡니다.
     */
    expect(visibleQuestions().length).toBeGreaterThan(before);
    expect(screen.getByRole('button', { name: '접기' })).toBeInTheDocument();
  });
});

describe('AttributeStep 막고 있는 칸', () => {
  const stuck = (errors: Record<string, string>) =>
    render(
      <AttributeStep
        definitions={INITIAL_ATTRIBUTES}
        categorySlug="museum"
        values={{ durationMinutes: 3 }}
        onChange={vi.fn()}
        errors={errors}
      />,
    );

  it('접어둔 자리에 있으면 펴서 보여준다', () => {
    /*
     * 「머무는 시간」은 뮤지엄에서 보조 속성이라 접혀 있습니다. 접힌 채로
     * 두면 붉은 글씨가 버튼 뒤에 숨고, 버튼 위 요약 줄이 화면에 있지도
     * 않은 칸을 가리키게 됩니다. 이 작업이 고치고 있는 바로 그 문제입니다.
     */
    stuck({ durationMinutes: '5분에서 600분 사이로 적어주세요.' });

    expect(screen.getByText('5분에서 600분 사이로 적어주세요.')).toBeInTheDocument();
    expect(screen.getByLabelText('머무는 시간')).toBeInTheDocument();
  });

  it('그 칸이 보이는 동안에는 다시 접지 못한다', () => {
    stuck({ durationMinutes: '5분에서 600분 사이로 적어주세요.' });

    // 접을 수 있게 두면 방금 편 이유가 한 번의 탭으로 사라집니다.
    expect(screen.getByRole('button', { name: '접기' })).toBeDisabled();
  });

  it('막는 것이 없으면 그대로 접어둔다', () => {
    stuck({});

    // 처음 보는 사람에게 열 개를 다 보이면 아무도 끝까지 안 채웁니다.
    expect(screen.queryByLabelText('머무는 시간')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /더 자세히 알려주기/ })).toBeEnabled();
  });

  it('먼저 보이는 칸이 막으면 접기 버튼은 건드리지 않는다', () => {
    render(
      <AttributeStep
        definitions={INITIAL_ATTRIBUTES}
        categorySlug="museum"
        values={{}}
        onChange={vi.fn()}
        errors={{ liftAccess: '고를 수 있는 답 중에서 골라주세요.' }}
      />,
    );

    // 엘리베이터는 원래 안 접히는 칸입니다. 그것 때문에 나머지를 펴면
    // 상관없는 칸 여섯 개가 함께 열립니다.
    expect(screen.getByRole('button', { name: /더 자세히 알려주기/ })).toBeEnabled();
  });
});
