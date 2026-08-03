import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { INITIAL_ATTRIBUTES, type AttributeDefinition } from '../shared/taxonomy';
import { AttributeBooleanField } from './AttributeBooleanField';

const find = (key: string) => {
  const definition = INITIAL_ATTRIBUTES.find((item) => item.key === key);
  if (!definition) throw new Error(`정의를 찾지 못했습니다: ${key}`);
  return definition;
};

const changingTable = find('changingTable');
const freeAdmission = find('freeAdmission');

const setup = (definition: AttributeDefinition, value: boolean | undefined) => {
  const onChange = vi.fn();
  render(<AttributeBooleanField definition={definition} value={value} onChange={onChange} />);
  return onChange;
};

const checked = () =>
  screen.getAllByRole('radio').find((radio) => radio.getAttribute('aria-checked') === 'true');

describe('AttributeBooleanField', () => {
  it('세 가지 답을 보여준다', () => {
    setup(changingTable, undefined);

    // 두 가지면 "확인해서 없음"과 "아무도 안 가봄"이 한 칸에 겹칩니다.
    expect(screen.getAllByRole('radio')).toHaveLength(3);
  });

  it('아무도 확인하지 않았으면 모름이 눌려 있다', () => {
    setup(changingTable, undefined);

    // 아무것도 안 눌린 채로 두면 "아직 안 한 일"처럼 보여 부담이 됩니다.
    expect(checked()).toHaveTextContent('모름');
  });

  it('없음을 고르면 false를 돌려준다', async () => {
    const onChange = setup(changingTable, undefined);

    await userEvent.click(screen.getByRole('radio', { name: '없음' }));

    // undefined가 아니라 false여야 합니다. 가서 확인한 정보입니다.
    expect(onChange).toHaveBeenCalledWith(false);
  });

  it('있음을 고르면 true를 돌려준다', async () => {
    const onChange = setup(changingTable, undefined);

    await userEvent.click(screen.getByRole('radio', { name: '있음' }));

    expect(onChange).toHaveBeenCalledWith(true);
  });

  it('모름으로 되돌리면 undefined를 돌려준다', async () => {
    const onChange = setup(changingTable, false);

    await userEvent.click(screen.getByRole('radio', { name: '모름' }));

    // 이 값을 받은 쪽은 키를 통째로 빼야 합니다. undefined를 값으로 넣으면
    // "모른다"가 아니라 "값이 undefined다"가 저장됩니다.
    expect(onChange).toHaveBeenCalledWith(undefined);
  });

  it('false와 undefined를 다르게 표시한다', () => {
    const { unmount } = render(
      <AttributeBooleanField definition={changingTable} value={false} onChange={vi.fn()} />,
    );
    expect(checked()).toHaveTextContent('없음');
    unmount();

    render(<AttributeBooleanField definition={changingTable} value={undefined} onChange={vi.fn()} />);
    expect(checked()).toHaveTextContent('모름');
  });

  it('답의 이름을 정의에서 읽는다', () => {
    setup(freeAdmission, undefined);

    // "입장료: 있음"은 말이 안 됩니다. "입장료: 무료"가 맞습니다.
    expect(screen.getByRole('radio', { name: '무료' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: '유료' })).toBeInTheDocument();
    expect(screen.queryByRole('radio', { name: '있음' })).not.toBeInTheDocument();
  });

  it('정의에 표현 규칙이 없으면 예/아니오로 내려앉는다', () => {
    const bare: AttributeDefinition = { ...changingTable, booleanDisplay: undefined };
    render(<AttributeBooleanField definition={bare} value={undefined} onChange={vi.fn()} />);

    // 규칙을 아직 안 붙인 속성이 추가돼도 칸은 그려져야 합니다.
    expect(screen.getByRole('radio', { name: '예' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: '아니오' })).toBeInTheDocument();
  });

  it('고른 답만 Tab을 받는다', async () => {
    setup(changingTable, undefined);

    await userEvent.tab();

    // 셋이 각자 Tab을 먹으면, 속성이 여럿인 폼에서 아래까지 내려가는 데
    // 수십 번이 걸립니다.
    expect(screen.getByRole('radio', { name: '모름' })).toHaveFocus();
    expect(screen.getByRole('radio', { name: '있음' })).toHaveAttribute('tabindex', '-1');
  });

  it('방향키로 답을 옮긴다', async () => {
    const onChange = setup(changingTable, undefined);
    await userEvent.tab();

    await userEvent.keyboard('{ArrowRight}');

    // 모름에서 오른쪽으로 돌면 첫 답인 "있음"입니다.
    expect(onChange).toHaveBeenCalledWith(true);
  });

  it('속성 이름을 묶음에 연결해 읽어준다', () => {
    setup(changingTable, undefined);

    // 화면을 보지 않는 사람에게 "있음"만 들리면 무엇이 있다는 건지 모릅니다.
    expect(screen.getByRole('radiogroup', { name: '기저귀 갈이대' })).toBeInTheDocument();
  });
});
