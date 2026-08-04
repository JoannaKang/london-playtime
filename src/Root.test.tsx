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
});
