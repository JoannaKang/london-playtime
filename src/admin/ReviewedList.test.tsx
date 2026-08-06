import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ReviewedList, type ReviewedRow } from './ReviewedList';

const row = (overrides: Partial<ReviewedRow> = {}): ReviewedRow => ({
  id: 'a',
  title: 'London Fields Playground',
  outcome: '올렸어요',
  when: '2026-08-06T09:00:00.000Z',
  ...overrides,
});

const setup = (props: Partial<Parameters<typeof ReviewedList>[0]> = {}) => {
  const onBack = vi.fn();
  render(<ReviewedList rows={[row()]} onBack={onBack} {...props} />);
  return { onBack };
};

describe('ReviewedList', () => {
  it('무엇을 어떻게 했는지 한 줄로 보여준다', () => {
    setup();

    expect(screen.getByText('London Fields Playground')).toBeInTheDocument();
    expect(screen.getByText(/올렸어요/)).toBeInTheDocument();
  });

  it('기계가 읽을 정확한 날짜를 함께 남긴다', () => {
    setup();

    const when = screen.getByText('2026-08-06');
    expect(when.tagName).toBe('TIME');
    expect(when).toHaveAttribute('dateTime', '2026-08-06T09:00:00.000Z');
  });

  it('날짜를 모르면 자리를 비운다', () => {
    setup({ rows: [row({ when: undefined })] });

    // 지어내지 않습니다. 언제인지 모르는 것과 오늘인 것은 다릅니다.
    expect(screen.queryByText(/2026/)).not.toBeInTheDocument();
    expect(screen.getByText('올렸어요')).toBeInTheDocument();
  });

  it('목록이라는 사실이 낭독에 남는다', () => {
    setup();

    const list = screen.getByRole('list', { name: '처리한 것' });
    expect(list.tagName).toBe('OL');
  });

  it('되돌릴 수 있으면 그 자리를 준다', async () => {
    const onUndo = vi.fn();
    setup({ rows: [row({ onUndo })] });

    await userEvent.click(screen.getByRole('button', { name: '대기 줄로 되돌리기' }));

    /*
     * 되돌리기는 대기 줄로 보내는 것이지 반대 판정이 아닙니다. 거절한
     * 것을 여기서 곧바로 승인하게 두면, 훑어보다가 한 번의 실수로 지도에
     * 올라갑니다.
     */
    expect(onUndo).toHaveBeenCalled();
  });

  it('되돌릴 수 없는 것에는 버튼을 두지 않는다', () => {
    setup({ rows: [row()] });

    // 정정 승인은 이미 장소를 고친 뒤라 예전 값을 되쓸 방법이 없습니다.
    expect(screen.queryByRole('button', { name: /되돌리기/ })).not.toBeInTheDocument();
  });

  it('되돌리는 동안에는 다른 줄도 누를 수 없다', () => {
    setup({
      rows: [row({ id: 'a', onUndo: vi.fn() }), row({ id: 'b', onUndo: vi.fn() })],
      undoing: 'a',
    });

    // 같은 건을 두 번 보내거나 두 건이 엇갈리면 어느 것이 처리됐는지
    // 화면과 실제가 어긋납니다.
    const buttons = screen.getAllByRole('button', { name: /되돌리/ });
    expect(buttons).toHaveLength(2);
    for (const button of buttons) expect(button).toBeDisabled();
    expect(screen.getByRole('button', { name: '되돌리는 중' })).toBeInTheDocument();
  });

  it('대기 줄로 돌아갈 수 있다', async () => {
    const { onBack } = setup();

    // 여기가 막다른 곳이면 탭을 다시 눌러 빠져나와야 합니다.
    await userEvent.click(screen.getByRole('button', { name: '대기 줄로' }));

    expect(onBack).toHaveBeenCalled();
  });

  it('처리한 게 없어도 오류처럼 보이지 않는다', () => {
    setup({ rows: [] });

    expect(screen.getByText('처리한 게 없어요')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('되돌리기가 실패하면 그렇게 말한다', () => {
    setup({ error: '이 건은 이미 처리했어요.' });

    expect(screen.getByRole('alert')).toHaveTextContent('이 건은 이미 처리했어요.');
  });
});
