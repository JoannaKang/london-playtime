import { isAdminPath } from './Root';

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
});
