import handler from './diagnose';

/**
 * 진단 함수가 지켜야 하는 것은 하나입니다. 아무것도 흘리지 않는 것.
 *
 * 이 주소는 누구나 열 수 있습니다. 폰에서 콘솔을 볼 수 없어 화면으로
 * 받아야 하는데, 그 편의가 키를 흘리는 값으로 오면 안 됩니다.
 */

const call = async () => {
  let payload: unknown;
  const response = {
    status() {
      return response;
    },
    json(body: unknown) {
      payload = body;
    },
  };
  await handler(null, response);
  return payload as Record<string, unknown>;
};

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('GET /api/diagnose', () => {
  it('환경변수는 있는지 없는지만 답한다', async () => {
    vi.stubEnv('VITE_SUPABASE_URL', 'https://project.supabase.co');
    vi.stubEnv('SUPABASE_SECRET_KEY', '아주-비밀스러운-값');

    const payload = await call();

    expect(payload.hasSupabaseSecret).toBe(true);
    expect(JSON.stringify(payload)).not.toContain('아주-비밀스러운-값');
    expect(JSON.stringify(payload)).not.toContain('project.supabase.co');
  });

  it('없으면 없다고 답한다', async () => {
    vi.stubEnv('SUPABASE_SECRET_KEY', '');

    expect((await call()).hasSupabaseSecret).toBe(false);
  });

  it('불러올 수 있는 모듈은 ok로 답한다', async () => {
    const payload = await call();

    // 여기가 실패로 나오면 그게 /api/places가 죽는 이유입니다.
    expect(payload.shared).toMatch(/^ok:/);
    expect(payload.logic).toMatch(/^ok:/);
  });
});
