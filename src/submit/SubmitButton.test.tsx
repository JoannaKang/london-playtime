import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SubmitButton } from './SubmitButton';

describe('SubmitButton', () => {
  it('무엇을 하는 버튼인지 글자로 말한다', () => {
    render(<SubmitButton onClick={vi.fn()} />);

    // 이 서비스는 여러 사람이 정보를 보태는 것이 전부인데, 보탤 수 있다는
    // 사실을 모르면 아무 일도 일어나지 않습니다. + 하나로는 전해지지 않습니다.
    expect(screen.getByRole('button', { name: '장소 등록' })).toBeInTheDocument();
  });

  it('누르면 알린다', async () => {
    const onClick = vi.fn();
    render(<SubmitButton onClick={onClick} />);

    await userEvent.click(screen.getByRole('button', { name: '장소 등록' }));

    expect(onClick).toHaveBeenCalled();
  });

  it('아이콘은 이름을 두 번 읽게 하지 않는다', () => {
    render(<SubmitButton onClick={vi.fn()} />);

    // 옆에 글자가 이미 있습니다.
    expect(document.querySelector('.submit-button__plus')).toHaveAttribute('aria-hidden', 'true');
  });
});
