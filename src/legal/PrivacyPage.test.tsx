import { render, screen } from '@testing-library/react';
import { PrivacyPage } from './PrivacyPage';
import { RETENTION_DAYS, UNUSED_PHOTO_DAYS } from '../shared/retention';

/**
 * 이 화면에는 분기가 없습니다. 그래서 모양을 확인하는 테스트가 아니라,
 * **문서가 코드와 어긋나지 않는지** 확인하는 테스트를 둡니다.
 *
 * 실제로 한 번 어긋났습니다. 방침에는 사진을 90일이라 적어두고 크론에는
 * 7일을 넣었습니다. 둘 다 각자 맞는 값이었지만 서로를 몰랐고, 읽는
 * 사람에게는 문서 쪽만 보입니다. 대외로 한 약속과 실제가 어긋나는 것은
 * 버그보다 나쁩니다 -- 아무도 안 볼 때 조용히 어긋난 채로 남습니다.
 */

describe('개인정보처리방침', () => {
  it('보관 기간을 실제로 지우는 코드와 같은 값으로 적는다', () => {
    render(<PrivacyPage />);

    expect(screen.getByText(`승인되지 않은 제출 — ${RETENTION_DAYS}일 뒤 삭제`)).toBeInTheDocument();
    expect(
      screen.getByText(`올렸지만 쓰이지 않은 사진 — ${UNUSED_PHOTO_DAYS}일 뒤 삭제`),
    ).toBeInTheDocument();
  });

  it('연락처가 한 곳으로 모인다', () => {
    render(<PrivacyPage />);

    // 삭제 요청이 도착할 곳입니다. 여러 개면 어디로 갔는지 놓칩니다.
    const inboxes = screen
      .getAllByRole('link')
      .map((link) => link.getAttribute('href'))
      .filter((href) => href?.startsWith('mailto:'));

    expect(new Set(inboxes).size).toBe(1);
  });
});
