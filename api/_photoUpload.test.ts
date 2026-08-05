import { handlePhotoUpload, PENDING_BUCKET, PUBLIC_BUCKET } from './_photoUpload';

const signing = (url = 'https://project.supabase.co/storage/v1/object/upload/sign/x/y?token=t') =>
  vi.fn(async (_path: string) => ({ ok: true as const, url }));

describe('handlePhotoUpload', () => {
  it('올릴 경로와 주소를 함께 돌려준다', async () => {
    const sign = signing();

    const outcome = await handlePhotoUpload({ sign, newPath: () => '2026-08/abc.jpg' });

    // 경로는 후기와 함께 서버로 다시 돌아옵니다. 주소만 주면 어디에 올렸는지
    // 화면이 주소에서 잘라내야 하고, 그러면 형식이 바뀔 때 조용히 깨집니다.
    expect(outcome.status).toBe(200);
    expect(outcome.body).toMatchObject({ path: '2026-08/abc.jpg', url: expect.stringContaining('token=') });
    expect(sign).toHaveBeenCalledWith('2026-08/abc.jpg');
  });

  it('경로에 클라이언트가 보낸 값을 섞지 않는다', async () => {
    const sign = signing();

    // 받는 값이 없습니다. 장소 id를 폴더로 쓰면 `../`로 버킷 밖을 가리키는
    // 길이 열리는데, 어느 장소의 사진인지는 후기 행이 이미 압니다.
    await handlePhotoUpload({ sign });

    const [path] = sign.mock.calls[0];
    expect(path).toMatch(/^\d{4}-\d{2}\/[0-9a-f-]{36}\.jpg$/);
  });

  it('연월 폴더 아래 무작위 이름을 쓴다', async () => {
    const sign = signing();

    await handlePhotoUpload({ sign });
    await handlePhotoUpload({ sign });

    // 순번이면 옆 번호를 넣어 남의 대기 사진을 떠볼 수 있습니다.
    const [first] = sign.mock.calls[0];
    const [second] = sign.mock.calls[1];
    expect(first).not.toBe(second);
    // 폴더가 같아야 나중에 오래된 것만 폴더째 지울 수 있습니다.
    expect(first.split('/')[0]).toBe(second.split('/')[0]);
  });

  it('서명에 실패하면 사유를 감추고 로그에만 남긴다', async () => {
    const log = vi.fn();
    const sign = vi.fn(async (_path: string) => ({
      ok: false as const,
      detail: 'Bucket not found: place-photos-pending',
      status: 404,
    }));

    const outcome = await handlePhotoUpload({ sign, log });

    // 버킷 이름과 키 설정이 나가면 저장소 구조를 알려주는 셈입니다.
    expect(outcome.status).toBe(502);
    expect(outcome.body.message).not.toContain('place-photos-pending');
    expect(outcome.body).not.toHaveProperty('url');
    expect(log).toHaveBeenCalledWith(expect.stringContaining('Bucket not found'));
  });

  it('저장소가 준 상태 번호는 사용자에게 전한다', async () => {
    const sign = vi.fn(async (_path: string) => ({
      ok: false as const,
      detail: 'Bucket not found',
      status: 404,
    }));

    const outcome = await handlePhotoUpload({ sign });

    /*
     * 폰에는 서버 로그를 볼 창구가 없습니다. 번호가 없으면 무엇이 잘못됐는지
     * 물어볼 수조차 없고, 숫자 하나로는 구조가 드러나지 않으면서 버킷이
     * 없는 것과 권한과 설정이 갈립니다.
     */
    expect(outcome.body.message).toContain('404');
  });

  it('상태 번호를 모르면 덧붙이지 않는다', async () => {
    const sign = vi.fn(async (_path: string) => ({ ok: false as const, detail: '연결 실패' }));

    const outcome = await handlePhotoUpload({ sign });

    // "(저장소 undefined)"는 아무것도 알려주지 않으면서 고장 난 것처럼 보입니다.
    expect(outcome.body.message).not.toContain('undefined');
    expect(outcome.body.message).not.toContain('저장소');
  });

  it('로그를 안 넘겨도 죽지 않는다', async () => {
    const sign = vi.fn(async (_path: string) => ({ ok: false as const, detail: '무언가 잘못됨' }));

    await expect(handlePhotoUpload({ sign })).resolves.toMatchObject({ status: 502 });
  });

  it('올라오는 자리와 보이는 자리가 다르다', () => {
    /*
     * 같은 버킷을 쓰면 승인 전 사진이 공개 주소로 보입니다. 주소를 아는
     * 사람에게는 이미 공개된 것이라 승인 절차가 있으나 마나가 됩니다.
     */
    expect(PENDING_BUCKET).not.toBe(PUBLIC_BUCKET);
  });
});
