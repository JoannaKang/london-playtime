import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AttributeFilterBar } from './AttributeFilterBar';
import type { FilterChip } from './filterChips';

const aircon: FilterChip = {
  id: 'airConditioning:true',
  attributeKey: 'airConditioning',
  value: true,
  label: '에어컨',
};
const groupTable: FilterChip = {
  id: 'groupTable:roomy',
  attributeKey: 'groupTable',
  value: 'roomy',
  label: '단체모임 가능',
};

interface Options {
  chips?: FilterChip[];
  selected?: string[];
  counts?: Record<string, number>;
}

const setup = ({ chips = [aircon, groupTable], selected = [], counts = {} }: Options = {}) => {
  const onChange = vi.fn();
  render(
    <AttributeFilterBar
      chips={chips}
      selected={selected}
      countOf={(chip) => counts[chip.id] ?? 1}
      onChange={onChange}
    />,
  );
  return onChange;
};

const chipAt = (name: RegExp) => screen.getByRole('button', { name });

describe('AttributeFilterBar', () => {
  it('넘겨받은 칩을 그대로 그린다', () => {
    setup();

    // 무엇을 그릴지는 정의가 정합니다. 여기는 개수도 이름도 모릅니다.
    expect(screen.getAllByRole('button')).toHaveLength(2);
  });

  it('고를 것이 없으면 줄을 안 그린다', () => {
    setup({ chips: [] });

    // 공원에 에어컨을 묻지 않는 것처럼, 칩이 없는 분류가 있습니다.
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
  });

  it('칩마다 몇 곳이 남는지 함께 보여준다', () => {
    setup({ counts: { 'airConditioning:true': 12 } });

    expect(chipAt(/에어컨/)).toHaveTextContent('12');
  });

  it('낭독에서는 숫자가 무엇의 수인지 함께 읽힌다', () => {
    setup({ counts: { 'airConditioning:true': 12 } });

    // 「에어컨 12」로만 읽히면 에어컨 대수로 들립니다.
    expect(chipAt(/에어컨/)).toHaveAccessibleName('에어컨, 12곳');
  });

  it('누르면 켠다', async () => {
    const onChange = setup();

    await userEvent.click(chipAt(/에어컨/));

    expect(onChange).toHaveBeenCalledWith(['airConditioning:true']);
  });

  it('켜둔 칩을 다시 누르면 끈다', async () => {
    const onChange = setup({ selected: ['airConditioning:true'] });

    await userEvent.click(chipAt(/에어컨/));

    expect(onChange).toHaveBeenCalledWith([]);
  });

  it('여럿을 함께 켤 수 있다', async () => {
    const onChange = setup({ selected: ['airConditioning:true'] });

    await userEvent.click(chipAt(/단체모임/));

    expect(onChange).toHaveBeenCalledWith(['airConditioning:true', 'groupTable:roomy']);
  });

  it('걸릴 곳이 없는 칩은 눌러도 켜지지 않는다', async () => {
    const onChange = setup({ counts: { 'airConditioning:true': 0 } });

    await userEvent.click(chipAt(/에어컨/));

    expect(onChange).not.toHaveBeenCalled();
  });

  it('걸릴 곳이 없는 칩도 탭 순서에는 남는다', () => {
    setup({ counts: { 'airConditioning:true': 0 } });
    const dead = chipAt(/에어컨/);

    /*
     * disabled를 쓰면 키보드·스위치 사용자에게는 이 칩이 아예 없는 것이
     * 됩니다. 「0건」은 부재가 아니라 정보입니다 -- 물어볼 수 있는 질문이
     * 무엇인지는 들려야 합니다.
     *
     * 누를 수 없는 것에 aria-pressed를 함께 붙이지 않습니다. 낭독이
     * 「토글, 안 눌림, 사용 안 함」을 잇따라 읽습니다.
     */
    expect(dead).not.toBeDisabled();
    expect(dead).toHaveAttribute('aria-disabled', 'true');
    expect(dead).not.toHaveAttribute('aria-pressed');
    expect(dead).toHaveAccessibleName('에어컨, 확인된 곳 없음');
  });

  it('켜둔 칩은 결과가 0이어도 끌 수 있다', async () => {
    const onChange = setup({
      selected: ['airConditioning:true'],
      counts: { 'airConditioning:true': 0 },
    });

    // 끄러 돌아올 자리가 없으면 빠져나갈 길이 없습니다.
    await userEvent.click(chipAt(/에어컨/));

    expect(onChange).toHaveBeenCalledWith([]);
  });

  it('전부 0건이어도 줄은 그린다', () => {
    setup({ counts: { 'airConditioning:true': 0, 'groupTable:roomy': 0 } });

    /*
     * 한때 이럴 때 줄을 통째로 걷었습니다. 클래스·공연에서 실제로 그
     * 상태가 됐는데, 다른 분류에는 다 있던 줄이 거기서만 없어서 버그로
     * 읽혔습니다. 줄이 뜰지가 화면에 안 보이는 데이터 상태에 달려 있으면
     * 사용자가 규칙을 배울 수가 없습니다.
     */
    expect(screen.getByRole('navigation')).toBeInTheDocument();
    expect(screen.getAllByRole('button')).toHaveLength(2);
  });

  it('들어오는 동안은 손가락을 막는다', () => {
    setup();
    const bar = screen.getByRole('navigation');

    /*
     * 이 줄이 생기면 카테고리 줄이 위로 올라가고, 방금 「카페」를 눌렀던
     * 자리에 속성 칩이 들어옵니다. 손가락이 안 떨어졌으면 누른 적 없는
     * 칩이 켜집니다.
     *
     * jsdom에는 레이아웃이 없어서 pointer-events가 실제로 막는지는 여기서
     * 확인할 수 없습니다. 표시가 붙고 애니메이션이 끝날 때 걷히는 것까지가
     * 단위 테스트의 몫이고, 진짜 확인은 실제 기기입니다.
     */
    expect(bar).toHaveClass('attribute-filter--entering');

    fireEvent.animationEnd(bar);

    expect(bar).not.toHaveClass('attribute-filter--entering');
  });
});
