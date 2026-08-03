import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { INITIAL_ATTRIBUTES, type AttributeDefinition } from '../shared/taxonomy';
import { AttributeNumberField } from './AttributeNumberField';

const duration = INITIAL_ATTRIBUTES.find((item) => item.key === 'durationMinutes');
if (!duration) throw new Error('durationMinutes 정의를 찾지 못했습니다.');

const setup = (value: number | undefined, definition: AttributeDefinition = duration) => {
  const onChange = vi.fn();
  render(<AttributeNumberField definition={definition} value={value} onChange={onChange} />);
  return onChange;
};

describe('AttributeNumberField', () => {
  it('이름과 값을 연결해 보여준다', () => {
    setup(90);

    expect(screen.getByLabelText('머무는 시간')).toHaveValue('90');
  });

  it('단위를 라벨이 아니라 칸 옆에 둔다', () => {
    setup(undefined);

    // 정의의 라벨은 "머무는 시간"이지 "머무는 시간(분)"이 아닙니다.
    // 단위는 값을 적을 때 붙는 것이지 이름의 일부가 아닙니다.
    expect(screen.getByText('분')).toBeInTheDocument();
    expect(screen.getByLabelText('머무는 시간')).toBeInTheDocument();
  });

  it('숫자 키패드를 띄운다', () => {
    setup(undefined);

    // 폰에서 문자 키보드가 뜨면 숫자를 적으려고 한 번 더 전환해야 합니다.
    expect(screen.getByLabelText('머무는 시간')).toHaveAttribute('inputmode', 'numeric');
  });

  it('적은 숫자를 돌려준다', async () => {
    const onChange = setup(undefined);

    await userEvent.type(screen.getByLabelText('머무는 시간'), '9');

    expect(onChange).toHaveBeenCalledWith(9);
  });

  it('비우면 undefined를 돌려준다', async () => {
    const onChange = setup(90);

    await userEvent.clear(screen.getByLabelText('머무는 시간'));

    // 빈 칸은 그 자체로 답하지 않았다는 뜻입니다.
    expect(onChange).toHaveBeenCalledWith(undefined);
  });

  it('타이핑 도중의 범위 밖 값을 막지 않는다', async () => {
    const onChange = setup(undefined);

    // 최솟값이 5인데 60을 적으려면 6을 거쳐야 합니다. 여기서 막으면
    // 최솟값 위쪽 숫자를 아예 적을 수 없게 됩니다. 범위 검사는 제출할 때 합니다.
    await userEvent.type(screen.getByLabelText('머무는 시간'), '6');

    expect(onChange).toHaveBeenCalledWith(6);
  });

  it('어림값이면 그렇게 적어도 된다고 알린다', () => {
    setup(undefined);

    // 정확한 값을 요구하는 것처럼 보이면 그냥 건너뜁니다.
    expect(screen.getByText('대략이면 돼요')).toBeInTheDocument();
    expect(screen.getByLabelText('머무는 시간')).toHaveAccessibleDescription('대략이면 돼요');
  });

  it('어림값이 아니면 안내를 붙이지 않는다', () => {
    const exact: AttributeDefinition = {
      ...duration,
      numberFormat: { storedUnit: 'minute', style: 'duration' },
    };
    setup(undefined, exact);

    expect(screen.queryByText('대략이면 돼요')).not.toBeInTheDocument();
    // 안 그린 곳을 가리키면 스크린 리더가 빈 설명을 읽습니다.
    expect(screen.getByLabelText('머무는 시간')).not.toHaveAttribute('aria-describedby');
  });

  it('화면이 모르는 단위는 정의가 준 꼬리말로 내려앉는다', () => {
    const floors: AttributeDefinition = {
      ...duration,
      label: '층수',
      numberFormat: { storedUnit: 'floor', suffix: '층' },
    };
    setup(undefined, floors);

    // 정의는 코드보다 먼저 늘어납니다. 모르는 단위가 와도 칸은 그려져야 합니다.
    expect(screen.getByText('층')).toBeInTheDocument();
  });

  it('단위를 알 길이 없으면 단위 없이 그린다', () => {
    const bare: AttributeDefinition = { ...duration, label: '개수', numberFormat: undefined };
    setup(undefined, bare);

    expect(screen.getByLabelText('개수')).toBeInTheDocument();
  });
});
