import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { AttributeDefinition } from '../shared/taxonomy';
import { MAX_TEXT_LENGTH } from '../shared/validateAttributes';
import { AttributeTextField } from './AttributeTextField';

const note: AttributeDefinition = {
  key: 'parkingNote',
  label: '주차 안내',
  type: 'text',
  categorySlugs: [],
  order: 1,
  isActive: true,
  showInFilter: false,
};

const setup = (value: string | undefined) => {
  const onChange = vi.fn();
  render(<AttributeTextField definition={note} value={value} onChange={onChange} />);
  return onChange;
};

describe('AttributeTextField', () => {
  it('이름과 값을 연결해 보여준다', () => {
    setup('건물 뒤편에 두 자리 있어요');

    expect(screen.getByLabelText('주차 안내')).toHaveValue('건물 뒤편에 두 자리 있어요');
  });

  it('적은 글을 그대로 돌려준다', async () => {
    const onChange = setup(undefined);

    await userEvent.type(screen.getByLabelText('주차 안내'), '뒤');

    expect(onChange).toHaveBeenCalledWith('뒤');
  });

  it('비우면 undefined를 돌려준다', async () => {
    const onChange = setup('뒤편');

    await userEvent.clear(screen.getByLabelText('주차 안내'));

    expect(onChange).toHaveBeenCalledWith(undefined);
  });

  it('공백만 남은 것은 안 적은 것으로 본다', async () => {
    const onChange = setup(undefined);

    await userEvent.type(screen.getByLabelText('주차 안내'), '  ');

    // 공백만 든 값이 저장되면 조회 화면에 빈 줄이 생깁니다.
    expect(onChange).toHaveBeenLastCalledWith(undefined);
  });

  it('저장 한계와 같은 길이에서 막는다', () => {
    setup(undefined);

    // 두 곳에 따로 적으면 폼이 통과시킨 값을 서버가 거절합니다.
    expect(screen.getByLabelText('주차 안내')).toHaveAttribute(
      'maxlength',
      String(MAX_TEXT_LENGTH),
    );
  });

  it('짧게 적는 동안에는 글자 수를 보여주지 않는다', () => {
    setup('뒤편에 두 자리 있어요');

    // 늘 떠 있으면 짧게 쓰라는 재촉으로 읽혀서, 도움이 되는 구체적인 이야기가 빠집니다.
    expect(screen.queryByText(/\/ 200자/)).not.toBeInTheDocument();
  });

  it('한계에 가까워지면 남은 길이를 알려준다', () => {
    setup('가'.repeat(MAX_TEXT_LENGTH - 5));

    expect(screen.getByText(`${MAX_TEXT_LENGTH - 5} / ${MAX_TEXT_LENGTH}자`)).toBeInTheDocument();
    expect(screen.getByLabelText('주차 안내')).toHaveAccessibleDescription(
      `${MAX_TEXT_LENGTH - 5} / ${MAX_TEXT_LENGTH}자`,
    );
  });
});
