import { handleQueue, readQueueKind } from './_adminQueue';

const row = {
  id: '37eb2ee8',
  schema_version: 1,
  name: 'Scenery',
  address: '171 Union St, London SE1 0LN, UK',
  lat: 51.50366,
  lng: -0.0993,
  category_slug: 'cafe',
  summary: '스페셜티커피 종류가 다양하고 테이블 간격이 넓어요.',
  attributes: {},
  tags: [],
  photos: [],
  status: 'pending',
  created_at: '2026-08-04T07:31:10.261125+00:00',
  updated_at: '2026-08-04T07:31:10.261125+00:00',
};

const returning = (rows: unknown[]) => vi.fn(async () => ({ ok: true as const, rows }));

/** 마지막으로 부른 조회 문자열을 봅니다. */
const queryOf = (select: ReturnType<typeof returning>) =>
  (select.mock.calls[0] as unknown as [string])[0];

describe('handleQueue', () => {
  it('대기 중인 제출을 화면이 쓰는 모양으로 돌려준다', async () => {
    const response = await handleQueue('pending', { select: returning([row]) });

    expect(response.status).toBe(200);
    expect(response.body.places).toMatchObject([{ id: '37eb2ee8', categorySlug: 'cafe' }]);
  });

  it('오래 기다린 것부터 가져온다', async () => {
    const select = returning([]);
    await handleQueue('pending', { select });

    // 완료 화면이 "보통 하루 안에요"라고 약속했습니다. 최신순으로 두면
    // 바쁜 날 오래된 것이 영영 뒤로 밀립니다.
    expect(queryOf(select)).toContain('status=eq.pending');
    expect(queryOf(select)).toContain('order=created_at.asc');
  });

  it('처리한 것은 최근순으로 가져온다', async () => {
    const select = returning([]);
    await handleQueue('reviewed', { select });

    // "아까 그거 어디 갔지"에 답하는 자리입니다.
    expect(queryOf(select)).toContain('order=reviewed_at.desc');
    expect(queryOf(select)).toContain('status=in.(approved,rejected)');
  });

  it('대기 줄에는 처리한 것을 섞지 않는다', async () => {
    const select = returning([]);
    await handleQueue('pending', { select });

    // 거절한 것이 남아 있으면 매번 다시 훑어야 하고, 그러면 줄이 절대
    // 비지 않습니다.
    expect(queryOf(select)).not.toContain('approved');
  });

  it('한 번에 가져오는 양에 천장을 둔다', async () => {
    const select = returning([]);
    await handleQueue('pending', { select });

    // 폰에서 여는 화면입니다. 언젠가 줄이 길어져도 응답이 끝없이 커지면 안 됩니다.
    expect(queryOf(select)).toMatch(/limit=\d+/);
  });

  it('모양이 어긋난 행은 빼고 나머지를 준다', async () => {
    const response = await handleQueue('pending', {
      select: returning([row, { ...row, lat: null }]),
    });

    // 한 행이 깨졌다고 목록 전체가 사라지면 관리자는 아무것도 못 합니다.
    expect(response.body.places).toHaveLength(1);
  });

  it('조회에 실패하면 사유를 감추고 알려준다', async () => {
    const log = vi.fn();
    const response = await handleQueue('pending', {
      select: async () => ({ ok: false, detail: '403: permission denied for table places' }),
      log,
    });

    // 관리자 화면이라도 브라우저에 남고, 컬럼 이름이 들어 있습니다.
    expect(response.status).toBe(502);
    expect(response.body.message).not.toMatch(/places|permission/);
    expect(log).toHaveBeenCalledWith(expect.stringContaining('permission denied'));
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

describe('진단', () => {
  it('평소에는 담지 않는다', async () => {
    const response = await handleQueue('pending', { select: returning([row]) });

    expect(response.body.debug).toBeUndefined();
  });

  it('부탁하면 받은 수와 남은 수를 알려준다', async () => {
    // 화면이 비었을 때 데이터베이스가 안 준 것인지 우리가 버린 것인지
    // 구분할 방법이 이것 말고 없습니다.
    const response = await handleQueue('pending', { select: returning([row, { 엉망: true }]) }, true);

    expect(response.body.debug).toMatchObject({ received: 2, kept: 1 });
    expect(response.body.debug?.query).toContain('status=eq.pending');
  });
});
