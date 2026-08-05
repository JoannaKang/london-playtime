import { publicPhotoUrl } from './photoUrl';

const env = {
  VITE_SUPABASE_URL: 'https://project.supabase.co',
  VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_값',
};

describe('publicPhotoUrl', () => {
  it('공개 버킷 주소를 만든다', () => {
    expect(publicPhotoUrl({ path: '2026-08/abc.jpg' }, env)).toBe(
      'https://project.supabase.co/storage/v1/object/public/place-photos/2026-08/abc.jpg',
    );
  });

  it('주소 끝의 빗금이 겹치지 않는다', () => {
    const url = publicPhotoUrl({ path: '2026-08/abc.jpg' }, {
      ...env,
      VITE_SUPABASE_URL: 'https://project.supabase.co/',
    });

    expect(url).not.toContain('.co//');
  });

  it('폴더 구분은 남기고 조각만 감싼다', () => {
    const url = publicPhotoUrl({ path: '2026-08/사진 한 장.jpg' }, env);

    // 빗금까지 감싸면 폴더가 파일 이름의 일부가 됩니다.
    expect(url).toContain('/2026-08/');
    expect(url).toContain('%20');
  });

  it('설정이 없으면 주소를 만들지 않는다', () => {
    /*
     * 빈 문자열이나 반쯤 만든 주소를 돌려주면 img가 지금 페이지를 다시
     * 부르거나 깨진 그림을 그립니다. 없다고 말해야 부르는 쪽이 안 그립니다.
     */
    expect(publicPhotoUrl({ path: '2026-08/abc.jpg' }, {})).toBeNull();
  });

  it('경로가 비면 주소를 만들지 않는다', () => {
    expect(publicPhotoUrl({ path: '' }, env)).toBeNull();
  });
});
