import { render, screen } from '@testing-library/react';
import { isAdminPath, isPrivacyPath, Root } from './Root';

describe('isAdminPath', () => {
  it('/admin이면 승인 화면으로 간다', () => {
    expect(isAdminPath('/admin')).toBe(true);
  });

  it('끝의 빗금을 무시한다', () => {
    // 주소를 손으로 치는 사람에게 빗금 하나로 다른 화면을 보여줄 이유가 없습니다.
    expect(isAdminPath('/admin/')).toBe(true);
    expect(isAdminPath('/admin//')).toBe(true);
  });

  it('비슷하기만 한 주소는 지도로 보낸다', () => {
    // 여기가 헐거우면 /administrator 같은 주소가 승인 화면을 엽니다.
    expect(isAdminPath('/')).toBe(false);
    expect(isAdminPath('/administrator')).toBe(false);
    expect(isAdminPath('/admin/queue')).toBe(false);
    expect(isAdminPath('/x/admin')).toBe(false);
    expect(isAdminPath('')).toBe(false);
  });

  it('물음표 뒤로도 들어갈 수 있다', () => {
    // /admin은 배포 설정에 기댑니다. 그 설정이 빠지면 404가 뜨는데,
    // 물음표 뒤는 파일 이름의 일부가 아니라 서버가 언제나 /를 찾습니다.
    expect(isAdminPath('/', '?admin')).toBe(true);
    expect(isAdminPath('/', '?admin=1')).toBe(true);
    expect(isAdminPath('/', '?debug&admin')).toBe(true);
  });

  it('다른 물음표 값은 지도 그대로 둔다', () => {
    expect(isAdminPath('/', '?debug')).toBe(false);
    expect(isAdminPath('/', '')).toBe(false);
  });

  it('토큰이 딸려 오면 주소가 어디든 승인 화면을 연다', () => {
    // Supabase는 우리가 보낸 "돌아올 주소"가 허용 목록에 없으면 조용히
    // 무시하고 Site URL로 보냅니다. 그러면 토큰이 지도 화면에 떨어지고
    // 아무도 안 읽어서 로그인이 영영 완성되지 않습니다.
    expect(isAdminPath('/', '', '#access_token=abc&refresh_token=def')).toBe(true);
  });

  it('로그인 실패도 승인 화면에서 알려준다', () => {
    // 지도를 보여주면 왜 로그인이 안 됐는지 알 방법이 없습니다.
    expect(isAdminPath('/', '', '#error=access_denied&error_code=otp_expired')).toBe(true);
  });

  it('그냥 해시가 붙은 주소는 지도 그대로 둔다', () => {
    expect(isAdminPath('/', '', '#')).toBe(false);
    expect(isAdminPath('/', '', '#section')).toBe(false);
  });
});

describe('isPrivacyPath', () => {
  it('/privacy면 방침 화면으로 간다', () => {
    expect(isPrivacyPath('/privacy')).toBe(true);
    expect(isPrivacyPath('/privacy/')).toBe(true);
  });

  it('비슷하기만 한 주소는 지도로 보낸다', () => {
    expect(isPrivacyPath('/')).toBe(false);
    expect(isPrivacyPath('/privacy-policy')).toBe(false);
    expect(isPrivacyPath('/privacy/cookies')).toBe(false);
    expect(isPrivacyPath('')).toBe(false);
  });
});

describe('Root', () => {
  it('/privacy에서 방침을 그린다', () => {
    render(<Root pathname="/privacy" />);

    expect(screen.getByRole('heading', { name: '개인정보처리방침' })).toBeInTheDocument();
  });

  it('방침을 보다 로그인해도 토큰이 먼저다', () => {
    /*
     * 로그인 링크는 「지금 있던 자리」로 돌아옵니다. 방침 페이지를 보다
     * 로그인했다면 그 자리가 /privacy인데, 방침을 먼저 그리면 토큰을 아무도
     * 읽지 않아 로그인이 영영 안 끝납니다.
     */
    render(<Root pathname="/privacy" hash="#access_token=값" />);

    expect(screen.queryByRole('heading', { name: '개인정보처리방침' })).toBeNull();
  });
});
