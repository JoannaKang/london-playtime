import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CATEGORY_GLYPHS } from '../places/categoryGlyphs';
import type { Category } from '../shared/taxonomy';
import { CategoryFilterBar } from './CategoryFilterBar';

const category = (slug: string, label: string, iconKey = 'cup'): Category => ({
  slug,
  label,
  iconKey,
  colorToken: `category-${slug}`,
  order: 1,
  isActive: true,
});

const categories = [
  category('cafe', '카페', 'cup'),
  category('museum', '뮤지엄', 'building-columns'),
  category('class', '클래스', 'music-notes'),
];

const setup = (selected: string[] = []) => {
  const onChange = vi.fn();
  render(<CategoryFilterBar categories={categories} selected={selected} onChange={onChange} />);
  return onChange;
};

const chip = (name: string) => screen.getByRole('button', { name });

describe('CategoryFilterBar', () => {
  it('넘겨받은 카테고리를 그대로 그린다', () => {
    setup();

    expect(chip('카페')).toBeInTheDocument();
    expect(chip('뮤지엄')).toBeInTheDocument();
    expect(chip('클래스')).toBeInTheDocument();
  });

  it('카테고리 개수가 늘어도 그대로 그린다', () => {
    const many = Array.from({ length: 9 }, (_, i) => category(`c${i}`, `카테고리${i}`));
    render(<CategoryFilterBar categories={many} selected={[]} onChange={vi.fn()} />);

    // 개수를 코드가 알 필요가 없어야 카테고리 추가에 배포가 필요 없습니다.
    expect(screen.getAllByRole('button')).toHaveLength(many.length + 1);
  });

  it('분류를 못 받았으면 아무것도 그리지 않는다', () => {
    render(<CategoryFilterBar categories={[]} selected={[]} onChange={vi.fn()} />);

    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('아무것도 고르지 않은 상태에서는 전체가 선택돼 있다', () => {
    setup();

    expect(chip('전체')).toHaveAttribute('aria-pressed', 'true');
    expect(chip('카페')).toHaveAttribute('aria-pressed', 'false');
  });

  it('칩을 누르면 선택에 추가한다', async () => {
    const onChange = setup();

    await userEvent.click(chip('카페'));

    expect(onChange).toHaveBeenCalledWith(['cafe']);
  });

  it('여러 카테고리를 함께 고를 수 있다', async () => {
    const onChange = setup(['cafe']);

    await userEvent.click(chip('뮤지엄'));

    // 부모의 실제 질문은 "먹일 곳"이라 카페와 레스토랑을 함께 보는 일이 흔합니다.
    expect(onChange).toHaveBeenCalledWith(['cafe', 'museum']);
  });

  it('선택된 칩을 다시 누르면 해제한다', async () => {
    const onChange = setup(['cafe', 'museum']);

    await userEvent.click(chip('카페'));

    expect(onChange).toHaveBeenCalledWith(['museum']);
  });

  it('마지막 하나를 해제하면 전체 표시로 돌아간다', async () => {
    const onChange = setup(['cafe']);

    await userEvent.click(chip('카페'));

    // 빈 지도는 고장으로 읽힙니다. 아무것도 안 보여주는 상태는 두지 않습니다.
    expect(onChange).toHaveBeenCalledWith([]);
  });

  it('칩마다 지도 핀과 같은 그림을 붙인다', () => {
    setup();

    // 색각 이상에서는 카테고리 색이 구분되지 않습니다. 사용자는 여기서
    // 어떤 그림이 어떤 카테고리인지 배우고 지도에서 그 그림을 찾습니다.
    const museumChip = chip('뮤지엄');
    expect(museumChip.querySelector('.category-icon')).not.toBeNull();
    expect(museumChip.querySelector('.category-icon__glyph path')).toHaveAttribute(
      'd',
      CATEGORY_GLYPHS['building-columns'],
    );
  });

  it('칩 색을 카테고리 정의에서 가져온다', () => {
    setup();

    // 색 값을 코드에 적지 않고 어떤 토큰을 쓸지만 가리킵니다.
    expect(chip('카페').getAttribute('style')).toContain('--category-cafe');
  });

  it('배지는 화면 낭독에서 빠진다', () => {
    setup();

    // 옆에 카테고리 이름이 이미 글자로 있어 두 번 읽으면 방해가 됩니다.
    expect(chip('카페').querySelector('.category-icon')).toHaveAttribute('aria-hidden', 'true');
  });

  it('전체를 누르면 선택을 모두 해제한다', async () => {
    const onChange = setup(['cafe', 'museum']);

    await userEvent.click(chip('전체'));

    expect(onChange).toHaveBeenCalledWith([]);
  });
});
