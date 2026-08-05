import { handleReviewQueue, readQueueKind } from './_reviewQueue';

const row = (overrides: Record<string, unknown> = {}) => ({
  id: 'r1',
  place_id: 'london-fields',
  body: '물놀이터는 6월 첫 주부터 열었어요.',
  photos: [],
  status: 'pending',
  created_at: '2026-08-01T09:00:00.000Z',
  places: { name: 'London Fields Playground', summary: '모래놀이터가 넓고 그늘이 있어요.' },
  ...overrides,
});

const deps = (rows: unknown = [row()], over: Record<string, unknown> = {}) => ({
  select: vi.fn(async (_query: string) => ({ ok: true as const, rows })),
  signView: vi.fn(async (path: string) => `https://project.supabase.co/sign/${path}?token=t`),
  ...over,
});

describe('handleReviewQueue', () => {
  it('대기 중인 것을 오래 기다린 순서로 물어본다', async () => {
    const d = deps();

    await handleReviewQueue('pending', d);

    // 완료 화면이 "보통 하루 안에요"라고 약속했으니 오래된 것이 앞에 와야
    // 그 약속이 지켜집니다.
    const [query] = d.select.mock.calls[0];
    expect(query).toContain('status=eq.pending');
    expect(query).toContain('order=created_at.asc');
  });

  it('처리한 것은 최근 순서로 물어본다', async () => {
    const d = deps();

    await handleReviewQueue('reviewed', d);

    // "아까 그거 어디 갔지"에 답하는 자리입니다.
    const [query] = d.select.mock.calls[0];
    expect(query).toContain('status=in.(approved,rejected)');
    expect(query).toContain('order=reviewed_at.desc');
  });

  it('장소 이름을 함께 가져와 담는다', async () => {
    const d = deps();

    const outcome = await handleReviewQueue('pending', d);

    // 글만 떼어놓고 보면 "여기 그늘이 없어요"가 광고인지 사실인지 판정할 수
    // 없습니다.
    expect(d.select.mock.calls[0][0]).toContain('places(name,summary)');
    expect(outcome.body.reviews?.[0].placeName).toBe('London Fields Playground');
  });

  it('그 장소의 추천 이유도 함께 담는다', async () => {
    const d = deps();

    const outcome = await handleReviewQueue('pending', d);

    // 이름은 어느 장소인지만 말하고, 어떤 곳인지는 말하지 않습니다. "여기
    // 그늘이 없어요"가 사실인지 광고인지는 그 뒤를 알아야 갈립니다.
    expect(outcome.body.reviews?.[0].placeSummary).toBe('모래놀이터가 넓고 그늘이 있어요.');
  });

  it('추천 이유가 비어 있으면 아예 담지 않는다', async () => {
    const d = deps([row({ places: { name: 'London Fields Playground', summary: '' } })]);

    const outcome = await handleReviewQueue('pending', d);

    // summary는 기본값이 빈 문자열이라 안 쓴 장소도 칸은 있습니다. 그대로
    // 보내면 화면이 빈 인용 상자를 그립니다.
    expect(outcome.body.reviews?.[0]).not.toHaveProperty('placeSummary');
    expect(outcome.body.reviews?.[0].placeName).toBe('London Fields Playground');
  });

  it('장소 이름을 못 받아도 후기는 담는다', async () => {
    const d = deps([row({ places: null })]);

    const outcome = await handleReviewQueue('pending', d);

    // 이름이 없다고 판정할 것이 사라지지는 않습니다.
    expect(outcome.body.reviews).toHaveLength(1);
    expect(outcome.body.reviews?.[0]).not.toHaveProperty('placeName');
  });

  it('대기 사진을 볼 수 있는 주소를 함께 만든다', async () => {
    const d = deps([row({ photos: [{ path: '2026-08/a.jpg' }, { path: '2026-08/b.jpg' }] })]);

    const outcome = await handleReviewQueue('pending', d);

    /*
     * 비공개 버킷이라 공개 주소가 없습니다. 화면이 만들 수 없고, 카드마다
     * 따로 부르게 하면 넘길 때마다 요청이 나가고 그 사이 빈 칸이 보입니다.
     */
    expect(d.signView).toHaveBeenCalledWith('2026-08/a.jpg');
    expect(outcome.body.reviews?.[0].photoUrls).toEqual([
      'https://project.supabase.co/sign/2026-08/a.jpg?token=t',
      'https://project.supabase.co/sign/2026-08/b.jpg?token=t',
    ]);
  });

  it('사진 주소를 못 만들어도 순서가 어긋나지 않는다', async () => {
    const d = deps([row({ photos: [{ path: 'a.jpg' }, { path: 'b.jpg' }] })], {
      signView: vi.fn(async (path: string) => (path === 'a.jpg' ? null : 'https://x/b')),
    });

    const outcome = await handleReviewQueue('pending', d);

    // 못 만든 것을 빼버리면 둘째 사진이 첫째 자리로 밀려서, 화면이 엉뚱한
    // 사진에 "이 사진 빼기"를 붙입니다.
    expect(outcome.body.reviews?.[0].photoUrls).toEqual(['', 'https://x/b']);
  });

  it('모양이 어긋난 행은 빼고 나머지를 담는다', async () => {
    const d = deps([row(), row({ id: 'r2', body: '' })]);

    const outcome = await handleReviewQueue('pending', d);

    expect(outcome.body.reviews).toHaveLength(1);
  });

  it('못 가져오면 사유를 감추고 로그에만 남긴다', async () => {
    const log = vi.fn();
    const d = deps([], {
      select: vi.fn(async () => ({
        ok: false as const,
        detail: 'relation "place_reviews" does not exist',
      })),
      log,
    });

    const outcome = await handleReviewQueue('pending', d);

    // 관리자 화면이라도 브라우저에 남고, 컬럼 이름과 제약 조건 이름이
    // 들어 있습니다.
    expect(outcome.status).toBe(502);
    expect(outcome.body.message).not.toContain('place_reviews');
    expect(log).toHaveBeenCalledWith(expect.stringContaining('does not exist'));
  });
});

describe('readQueueKind', () => {
  it('모르는 값은 대기 줄로 본다', () => {
    // 이 값은 우리 화면이 만듭니다. 잘못 왔을 때 오류를 띄우는 것보다
    // 기본 화면을 보여주는 편이 낫습니다.
    expect(readQueueKind('reviewed')).toBe('reviewed');
    expect(readQueueKind('아무거나')).toBe('pending');
    expect(readQueueKind(undefined)).toBe('pending');
  });
});
