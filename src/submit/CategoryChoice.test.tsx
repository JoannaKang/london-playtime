import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { INITIAL_CATEGORIES } from '../shared/taxonomy';
import { CategoryChoice } from './CategoryChoice';

const setup = (value = '', error?: string) => {
  const onChange = vi.fn();
  render(
    <CategoryChoice
      categories={INITIAL_CATEGORIES}
      value={value}
      onChange={onChange}
      error={error}
    />,
  );
  return onChange;
};

describe('CategoryChoice', () => {
  it('넘겨받은 카테고리를 그대로 그린다', () => {
    setup();

    // 목록을 코드가 알면 카테고리 하나 추가에 배포가 필요해집니다.
    expect(screen.getAllByRole('radio')).toHaveLength(INITIAL_CATEGORIES.length);
    expect(screen.getByRole('radio', { name: /뮤지엄·갤러리/ })).toBeInTheDocument();
  });

  it('필터 바와 달리 전체 칩을 두지 않는다', () => {
    setup();

    // 필터에서 "전체"는 아무것도 안 고른 상태를 뜻하지만, 제출에서는
    // 아무것도 안 고른 상태가 실제로 존재해야 합니다.
    expect(screen.queryByRole('radio', { name: '전체' })).not.toBeInTheDocument();
  });

  it('아무것도 고르지 않은 상태로 시작한다', () => {
    setup();

    const checked = screen
      .getAllByRole('radio')
      .filter((radio) => radio.getAttribute('aria-checked') === 'true');
    expect(checked).toHaveLength(0);
  });

  it('고르면 그 카테고리를 돌려준다', async () => {
    const onChange = setup();

    await userEvent.click(screen.getByRole('radio', { name: /카페/ }));

    expect(onChange).toHaveBeenCalledWith('cafe');
  });

  it('하나만 고를 수 있다', async () => {
    setup('cafe');

    expect(screen.getByRole('radio', { name: /카페/ })).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByRole('radio', { name: /레스토랑/ })).toHaveAttribute(
      'aria-checked',
      'false',
    );
  });

  it('아직 안 골랐어도 키보드로 들어갈 수 있다', async () => {
    setup();

    await userEvent.tab();

    // 전부 tabIndex -1이면 이 묶음에 키보드로 도달할 방법이 없어집니다.
    expect(screen.getAllByRole('radio')[0]).toHaveFocus();
  });

  it('방향키로 고를 수 있다', async () => {
    const onChange = setup('restaurant');
    await userEvent.tab();

    await userEvent.keyboard('{ArrowRight}');

    expect(onChange).toHaveBeenCalledWith(INITIAL_CATEGORIES[1].slug);
  });

  it('오류를 칸에 붙여 읽어준다', () => {
    setup('', '어떤 곳인지 하나만 골라주세요.');

    // 화면 맨 위에만 오류를 모아두면 어느 칸을 고쳐야 하는지 알 수 없습니다.
    expect(screen.getByRole('radiogroup')).toHaveAccessibleDescription(
      '어떤 곳인지 하나만 골라주세요.',
    );
    expect(screen.getByRole('radiogroup')).toHaveAttribute('aria-invalid', 'true');
  });

  it('정의를 아직 못 받아왔으면 그리지 않는다', () => {
    const { container } = render(
      <CategoryChoice categories={[]} value="" onChange={vi.fn()} />,
    );

    expect(container).toBeEmptyDOMElement();
  });
});
