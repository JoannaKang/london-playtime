import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { INITIAL_CATEGORIES } from '../shared/taxonomy';
import type { DraftField } from '../shared/validateDraft';
import { BasicsStep, type BasicsDraft } from './BasicsStep';

const empty: BasicsDraft = { name: '', categorySlug: '', summary: '' };

const setup = (
  draft: Partial<BasicsDraft> = {},
  errors: Partial<Record<DraftField, string>> = {},
) => {
  const onChange = vi.fn();
  render(
    <BasicsStep
      categories={INITIAL_CATEGORIES}
      draft={{ ...empty, ...draft }}
      onChange={onChange}
      errors={errors}
    />,
  );
  return onChange;
};

describe('BasicsStep', () => {
  it('세 가지를 한 화면에서 묻는다', () => {
    setup();

    // 같은 질문의 세 조각입니다. 셋 다 짧고 셋 다 필수입니다.
    expect(screen.getByLabelText('장소 이름')).toBeInTheDocument();
    expect(screen.getByRole('radiogroup', { name: '어떤 곳인가요' })).toBeInTheDocument();
    expect(screen.getByLabelText('왜 좋았나요')).toBeInTheDocument();
  });

  it('적은 이름을 위로 올린다', async () => {
    const onChange = setup();

    await userEvent.type(screen.getByLabelText('장소 이름'), 'D');

    expect(onChange).toHaveBeenCalledWith({ name: 'D' });
  });

  it('고른 카테고리를 위로 올린다', async () => {
    const onChange = setup();

    await userEvent.click(screen.getByRole('radio', { name: /카페/ }));

    expect(onChange).toHaveBeenCalledWith({ categorySlug: 'cafe' });
  });

  it('추천 이유는 여러 줄로 적을 수 있다', () => {
    setup();

    // 한 줄짜리 칸은 한 줄만 적게 만듭니다.
    expect(screen.getByLabelText('왜 좋았나요').tagName).toBe('TEXTAREA');
  });

  it('영문 이름으로 적어달라고 미리 알려준다', () => {
    setup();

    // 다 적고 나서 알려주면 고치라는 말이 됩니다.
    expect(screen.getByLabelText('장소 이름')).toHaveAccessibleDescription(
      /구글 지도에 나오는 영문 이름/,
    );
  });

  it('구글 지도에 없는 곳도 적을 수 있다고 말한다', () => {
    setup();

    // 베이비 클래스는 대개 구글 지도에 자기 이름으로 없습니다. 영문 이름만
    // 말하면 그 사람은 첫 칸에서 멈춥니다.
    expect(screen.getByLabelText('장소 이름')).toHaveAccessibleDescription(
      /없으면 아는 이름으로 적어도 돼요/,
    );
  });

  it('한글 이름을 막지는 않는다', async () => {
    const onChange = setup();

    await userEvent.type(screen.getByLabelText('장소 이름'), '한');

    // 런던에도 한글 간판을 단 가게가 있습니다. 진짜 제출을 막는 쪽이
    // 검색이 한 번 빗나가는 것보다 손해가 큽니다.
    expect(onChange).toHaveBeenCalledWith({ name: '한' });
  });

  it('추천 이유가 왜 필요한지 말해준다', () => {
    setup();

    expect(screen.getByLabelText('왜 좋았나요')).toHaveAccessibleDescription(
      /이게 이 지도의 전부예요/,
    );
  });

  it('짧게 적는 동안에는 글자 수를 보여주지 않는다', () => {
    setup({ summary: '유모차 끌고 들어가기 좋아요' });

    expect(screen.queryByText(/\/ 300자/)).not.toBeInTheDocument();
  });

  it('한계에 가까워지면 남은 길이를 알려준다', () => {
    setup({ summary: '가'.repeat(280) });

    expect(screen.getByText('280 / 300자')).toBeInTheDocument();
  });

  it('오류를 해당 칸에 붙여 읽어준다', () => {
    setup({}, { name: '장소 이름이 필요해요.', summary: '조금만 더 적어주세요.' });

    // 화면 맨 위에 모아두면 어느 칸을 고쳐야 하는지 다시 찾아야 하고,
    // 폰에서는 그 둘이 한 화면에 같이 있지도 않습니다.
    const name = screen.getByLabelText('장소 이름');
    expect(name).toHaveAttribute('aria-invalid', 'true');
    expect(name).toHaveAccessibleDescription(/장소 이름이 필요해요/);
    expect(screen.getByLabelText('왜 좋았나요')).toHaveAccessibleDescription(/조금만 더 적어주세요/);
  });

  it('오류가 없으면 안내만 읽어준다', () => {
    setup();

    // 안 그린 곳을 가리키면 스크린 리더가 빈 설명을 읽습니다.
    const name = screen.getByLabelText('장소 이름');
    expect(name).not.toHaveAttribute('aria-invalid');
    expect(name.getAttribute('aria-describedby')).toBe('place-name-hint');
  });
});
