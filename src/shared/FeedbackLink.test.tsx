import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { FeedbackLink } from './FeedbackLink';

const env = (value?: string) => ({ VITE_FEEDBACK_FORM_URL: value }) as ImportMetaEnv;

describe('FeedbackLink', () => {
  it('주소가 있으면 그 폼으로 가는 링크를 그린다', () => {
    render(<FeedbackLink label="이런 분류가 있으면 좋겠어요" env={env('https://forms.gle/x')} />);

    const link = screen.getByRole('link', { name: /이런 분류가 있으면 좋겠어요/ });
    expect(link).toHaveAttribute('href', 'https://forms.gle/x');
  });

  it('새 탭으로 열고, 그 사실을 읽을 수 있게 적는다', () => {
    render(<FeedbackLink label="의견 보내기" env={env('https://forms.gle/x')} />);

    const link = screen.getByRole('link', { name: /의견 보내기/ });
    expect(link).toHaveAttribute('target', '_blank');
    // opener를 끊지 않으면 열린 쪽이 우리 탭 주소를 바꿀 수 있습니다.
    expect(link.getAttribute('rel')).toContain('noopener');
    expect(link).toHaveAccessibleName(/새 창/);
  });

  it('화살표는 읽히지 않는다', () => {
    render(<FeedbackLink label="의견 보내기" env={env('https://forms.gle/x')} />);

    // "의견 보내기 오른쪽 화살표"로 읽히면 안 됩니다.
    expect(screen.getByRole('link').textContent).toContain('→');
    expect(screen.getByRole('link').getAttribute('aria-label')).toBeNull();
    expect(screen.getByRole('link')).toHaveAccessibleName('의견 보내기 새 창으로 열려요');
  });

  it('주소가 없으면 아무것도 그리지 않는다', () => {
    // 이 판단을 놓는 쪽에 맡기지 않습니다. 두 자리에 놓이는데 같은
    // 조건문을 두 번 쓰면 언젠가 한 쪽만 고칩니다.
    const { container } = render(<FeedbackLink label="의견 보내기" env={env()} />);

    expect(container).toBeEmptyDOMElement();
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('https가 아닌 주소는 링크가 되지 않는다', () => {
    const { container } = render(
      <FeedbackLink label="의견 보내기" env={env('javascript:alert(1)')} />,
    );

    expect(container).toBeEmptyDOMElement();
  });
});
