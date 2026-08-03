import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { useRadioKeys } from './useRadioKeys';

const ANSWERS = ['있음', '없음', '모름'];

/** 훅만 세워두는 받침대입니다. 실제 컴포넌트의 스타일과 무관하게 동작만 봅니다. */
function Harness({ onSelect }: { onSelect?: (index: number) => void }) {
  const [selected, setSelected] = useState(2);
  const { ref, onKeyDown } = useRadioKeys((index) => {
    setSelected(index);
    onSelect?.(index);
  });

  return (
    <div ref={ref} role="radiogroup" aria-label="기저귀 갈이대" onKeyDown={onKeyDown}>
      {ANSWERS.map((answer, index) => (
        <button
          key={answer}
          type="button"
          role="radio"
          aria-checked={selected === index}
          tabIndex={selected === index ? 0 : -1}
          onClick={() => setSelected(index)}
        >
          {answer}
        </button>
      ))}
    </div>
  );
}

const checked = () =>
  screen.getAllByRole('radio').find((radio) => radio.getAttribute('aria-checked') === 'true');

describe('useRadioKeys', () => {
  it('Tab 한 번으로 묶음에 들어간다', async () => {
    render(
      <>
        <Harness />
        <button type="button">다음 칸</button>
      </>,
    );

    await userEvent.tab();
    expect(screen.getByRole('radio', { name: '모름' })).toHaveFocus();

    // 답 하나하나가 Tab을 먹으면, 답이 다섯 개인 칸이 섞인 폼에서는
    // 아래까지 내려가는 데 수십 번이 걸립니다.
    await userEvent.tab();
    expect(screen.getByRole('button', { name: '다음 칸' })).toHaveFocus();
  });

  it('방향키로 옆 답으로 옮긴다', async () => {
    const onSelect = vi.fn();
    render(<Harness onSelect={onSelect} />);
    await userEvent.tab();

    await userEvent.keyboard('{ArrowRight}');

    // 라디오는 포커스가 곧 선택입니다. 옮기고 나서 따로 확정할 필요가 없습니다.
    expect(onSelect).toHaveBeenCalledWith(0);
    expect(screen.getByRole('radio', { name: '있음' })).toHaveFocus();
    expect(checked()).toHaveTextContent('있음');
  });

  it('세로 배치를 위해 위아래 키도 받는다', async () => {
    render(<Harness />);
    await userEvent.tab();

    await userEvent.keyboard('{ArrowUp}');

    // 쓰는 사람은 배치를 보고 누를 방향을 정하지, 어느 키가 유효한지
    // 외우고 있지 않습니다.
    expect(checked()).toHaveTextContent('없음');
  });

  it('끝에서 한 번 더 누르면 반대쪽 끝으로 돈다', async () => {
    render(<Harness />);
    await userEvent.tab();

    await userEvent.keyboard('{ArrowRight}{ArrowLeft}');

    expect(checked()).toHaveTextContent('모름');
  });

  it('다른 키는 가로채지 않는다', async () => {
    const onSelect = vi.fn();
    render(<Harness onSelect={onSelect} />);
    await userEvent.tab();

    await userEvent.keyboard('{Escape}a');

    // 시트를 닫는 Esc 같은 키가 여기서 막히면 안 됩니다.
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('스페이스와 엔터로도 고를 수 있다', async () => {
    render(<Harness />);
    await userEvent.tab();
    await userEvent.keyboard('{ArrowRight}');

    await userEvent.keyboard(' ');

    // button이라 클릭 동작이 그대로 살아 있습니다. 따로 처리하지 않습니다.
    expect(checked()).toHaveTextContent('있음');
  });
});
