import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { INITIAL_ATTRIBUTES, type AttributeDefinition } from '../shared/taxonomy';
import { AttributeChoiceField } from './AttributeChoiceField';

const find = (key: string) => {
  const definition = INITIAL_ATTRIBUTES.find((item) => item.key === key);
  if (!definition) throw new Error(`정의를 찾지 못했습니다: ${key}`);
  return definition;
};

const liftAccess = find('liftAccess'); // select
const ageBands = find('ageBands'); // multiselect

const setup = (definition: AttributeDefinition, value: string | string[] | undefined) => {
  const onChange = vi.fn();
  render(<AttributeChoiceField definition={definition} value={value} onChange={onChange} />);
  return onChange;
};

describe('AttributeChoiceField — 하나만 고르기', () => {
  it('정의된 답과 모름을 함께 보여준다', () => {
    setup(liftAccess, undefined);

    // 정의에 있는 답 셋 + 모름.
    expect(screen.getAllByRole('radio')).toHaveLength(4);
    expect(screen.getByRole('radio', { name: '엘리베이터 있음' })).toBeInTheDocument();
  });

  it('짧은 이름이 아니라 온전한 답을 보여준다', () => {
    setup(liftAccess, undefined);

    // shortLabel("1층, 계단 없음")은 항목명이 옆에 이미 있는 요약 줄용입니다.
    // 폼에서는 그 자체로 문장이 되는 label이라야 무엇을 고르는지 압니다.
    expect(screen.getByRole('radio', { name: '1층이라 계단 없음' })).toBeInTheDocument();
    expect(screen.queryByRole('radio', { name: '1층, 계단 없음' })).not.toBeInTheDocument();
  });

  it('아무도 확인하지 않았으면 모름이 눌려 있다', () => {
    setup(liftAccess, undefined);

    expect(screen.getByRole('radio', { name: '모름' })).toHaveAttribute('aria-checked', 'true');
  });

  it('고르면 그 값을 돌려준다', async () => {
    const onChange = setup(liftAccess, undefined);

    await userEvent.click(screen.getByRole('radio', { name: '계단만 있음' }));

    expect(onChange).toHaveBeenCalledWith('stairsOnly');
  });

  it('모름으로 되돌리면 undefined를 돌려준다', async () => {
    const onChange = setup(liftAccess, 'lift');

    await userEvent.click(screen.getByRole('radio', { name: '모름' }));

    expect(onChange).toHaveBeenCalledWith(undefined);
  });

  it('고른 답만 눌린 상태로 보여준다', () => {
    setup(liftAccess, 'lift');

    expect(screen.getByRole('radio', { name: '엘리베이터 있음' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    expect(screen.getByRole('radio', { name: '모름' })).toHaveAttribute('aria-checked', 'false');
  });

  it('속성 이름을 묶음에 연결해 읽어준다', () => {
    setup(liftAccess, undefined);

    expect(screen.getByRole('radiogroup', { name: /엘리베이터/ })).toBeInTheDocument();
  });

  it('답이 넷이어도 Tab 한 번으로 들어가고 나간다', async () => {
    render(
      <>
        <AttributeChoiceField definition={liftAccess} value={undefined} onChange={vi.fn()} />
        <button type="button">다음 칸</button>
      </>,
    );

    await userEvent.tab();
    expect(screen.getByRole('radio', { name: '모름' })).toHaveFocus();

    await userEvent.tab();
    expect(screen.getByRole('button', { name: '다음 칸' })).toHaveFocus();
  });

  it('방향키로 답을 옮긴다', async () => {
    const onChange = setup(liftAccess, undefined);
    await userEvent.tab();

    await userEvent.keyboard('{ArrowDown}');

    // 맨 아래 "모름"에서 아래로 돌면 첫 답입니다.
    expect(onChange).toHaveBeenCalledWith('lift');
  });

  it('마지막 답에서 아래로 가면 모름으로 돌아온다', async () => {
    const onChange = setup(liftAccess, 'stairsOnly');
    await userEvent.tab();

    await userEvent.keyboard('{ArrowDown}');

    // "모름"은 정의된 답 뒤에 하나 더 붙습니다. 순번이 답 목록을 넘어가면
    // 답이 아니라 undefined여야 합니다.
    expect(onChange).toHaveBeenCalledWith(undefined);
  });
});

describe('AttributeChoiceField — 여러 개 고르기', () => {
  it('모름 칸을 두지 않는다', () => {
    setup(ageBands, undefined);

    // 비워둔 것이 곧 모름입니다. 칩을 하나 더 두면 "모름"과 "아무것도 안 고름"이
    // 같은 뜻인데 화면에 두 가지로 존재하게 됩니다.
    expect(screen.queryByRole('button', { name: '모름' })).not.toBeInTheDocument();
    expect(screen.getAllByRole('button')).toHaveLength(4);
  });

  it('여러 개를 고를 수 있다고 알린다', async () => {
    const onChange = setup(ageBands, ['baby']);

    // radio로 그리면 하나만 고를 수 있다고 안내됩니다.
    expect(screen.queryAllByRole('radio')).toHaveLength(0);
    expect(screen.getByRole('button', { name: '0~12개월' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    await userEvent.click(screen.getByRole('button', { name: '1~2세' }));
    expect(onChange).toHaveBeenCalledWith(['baby', 'toddler']);
  });

  it('방향키가 칩을 건드리지 않는다', async () => {
    const onChange = setup(ageBands, ['baby']);
    await userEvent.tab();

    await userEvent.keyboard('{ArrowRight}{ArrowDown}');

    // 여러 개 고르는 칸은 라디오가 아닙니다. 방향키로 선택이 옮겨 다니면
    // 고른 것이 풀리고 다른 것이 켜집니다.
    expect(onChange).not.toHaveBeenCalled();
  });

  it('고른 것을 다시 누르면 뺀다', async () => {
    const onChange = setup(ageBands, ['baby', 'toddler']);

    await userEvent.click(screen.getByRole('button', { name: '0~12개월' }));

    expect(onChange).toHaveBeenCalledWith(['toddler']);
  });

  it('마지막 하나를 빼면 빈 배열이 아니라 undefined를 돌려준다', async () => {
    const onChange = setup(ageBands, ['baby']);

    await userEvent.click(screen.getByRole('button', { name: '0~12개월' }));

    // 빈 배열은 "확인해봤는데 해당하는 연령이 없다"는 값이 되어 저장됩니다.
    // 우리가 뜻하는 것은 "아직 모른다"이고, 그건 키가 없는 상태입니다.
    expect(onChange).toHaveBeenCalledWith(undefined);
  });
});

describe('AttributeChoiceField — 정의가 부실할 때', () => {
  it('답 목록이 없으면 아예 그리지 않는다', () => {
    const bare: AttributeDefinition = { ...liftAccess, options: undefined };
    const { container } = render(
      <AttributeChoiceField definition={bare} value={undefined} onChange={vi.fn()} />,
    );

    // 고를 것이 없는 칸이 자리만 차지하면 사용자는 무엇을 놓쳤는지 찾게 됩니다.
    expect(container).toBeEmptyDOMElement();
  });
});
