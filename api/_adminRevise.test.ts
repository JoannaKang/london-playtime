import { handleRevise, type ReviseDeps } from './_adminRevise';

const HERE = { lat: 51.5145, lng: -0.1097 };

const valid = (overrides: Record<string, unknown> = {}) => ({
  id: 'p1',
  name: 'The Garden Room at Middle Temple',
  address: 'Middle Temple Ln, London EC4Y 9BT, UK',
  summary: '야외 정원이 있어서 아이들이 돌아다녀도 괜찮아요.',
  lat: HERE.lat,
  lng: HERE.lng,
  ...overrides,
});

const deps = (overrides: Partial<ReviseDeps> = {}): ReviseDeps => ({
  loadLocation: vi.fn(async () => HERE),
  update: vi.fn(async () => ({ ok: true as const, changed: 1 })),
  ...overrides,
});

/** update가 실제로 받은 patch. */
const patchOf = (used: ReviseDeps) =>
  (vi.mocked(used.update).mock.calls[0]?.[2] ?? {}) as Record<string, unknown>;

describe('handleRevise', () => {
  it('고친 값을 저장한다', async () => {
    const used = deps();
    const result = await handleRevise(valid({ name: 'The Garden Room' }), used);

    expect(result.status).toBe(200);
    expect(patchOf(used)).toMatchObject({ name: 'The Garden Room' });
  });

  it('대기 중일 때만 고친다', async () => {
    // 승인된 장소를 고치는 길은 정정 줄 하나입니다. 두 문이 같은 행을
    // 고치면 어느 쪽이 마지막이었는지 알 방법이 없습니다.
    const used = deps();
    await handleRevise(valid(), used);

    expect(vi.mocked(used.update).mock.calls[0]?.[1]).toBe('pending');
  });

  it('status를 보내도 받지 않는다', async () => {
    /*
     * 고치기와 승인은 다른 동작입니다. 여기로 승인이 새면 "고쳤으니
     * 맞겠지"로 넘어가는 길이 생깁니다.
     */
    const used = deps();
    await handleRevise(valid({ status: 'approved' }), used);

    expect(patchOf(used)).not.toHaveProperty('status');
    expect(patchOf(used)).not.toHaveProperty('reviewed_at');
  });

  it('핀을 옮기면 대조해둔 주소를 비운다', async () => {
    // 옛 자리의 주소를 새 핀 옆에 「핀 자리」라고 적어두면, 관리자는
    // 이제는 없는 자리와 주소를 대조하게 됩니다.
    const used = deps();
    await handleRevise(valid({ lat: 51.5296, lng: -0.0553 }), used);

    expect(patchOf(used).geocoded_address).toBeNull();
  });

  it('핀을 안 건드리면 대조해둔 주소를 그대로 둔다', async () => {
    // 주소 오타만 고쳤을 때 핀 자리 정보까지 잃으면, 고친 뒤에 오히려
    // 대조할 재료가 줄어듭니다.
    const used = deps();
    await handleRevise(valid({ address: 'Middle Temple Ln, London EC4Y 9BT' }), used);

    expect(patchOf(used)).not.toHaveProperty('geocoded_address');
  });

  it('마지막 자리가 흔들린 좌표는 움직인 것으로 보지 않는다', async () => {
    // 지도가 돌려준 값이 왕복하면서 미세하게 달라지는 것만으로 대조
    // 결과를 버리면, 아무것도 안 고쳐도 경고가 생깁니다.
    const used = deps();
    await handleRevise(valid({ lat: HERE.lat + 1e-9 }), used);

    expect(patchOf(used)).not.toHaveProperty('geocoded_address');
  });

  it('등록 폼과 같은 검사를 지난다', async () => {
    const used = deps();
    const result = await handleRevise(valid({ name: '  ' }), used);

    expect(result.status).toBe(400);
    expect(result.body.message).toBe('장소 이름이 필요해요.');
    expect(used.update).not.toHaveBeenCalled();
  });

  it('런던 밖으로는 옮기지 못한다', async () => {
    const used = deps();
    const result = await handleRevise(valid({ lat: 53.4808, lng: -2.2426 }), used);

    expect(result.status).toBe(400);
    expect(used.update).not.toHaveBeenCalled();
  });

  it('좌표를 안 보내면 핀부터 맞추라고 한다', async () => {
    // "런던에서 30km 안의 장소만"이라고 답하면 안 됩니다. 안 보낸 것과
    // 엉뚱한 데 찍은 것은 다른 실수입니다.
    const used = deps();
    const result = await handleRevise(valid({ lat: undefined, lng: undefined }), used);

    expect(result.body.message).toContain('핀');
  });

  it('본문을 못 읽으면 저장하지 않는다', async () => {
    const used = deps();

    for (const body of [null, 'text', [], {}]) {
      expect((await handleRevise(body, used)).status).toBe(400);
    }
    expect(used.update).not.toHaveBeenCalled();
  });

  it('그새 판정이 끝났으면 이미 처리했다고 답한다', async () => {
    const used = deps({ loadLocation: vi.fn(async () => null) });
    const result = await handleRevise(valid(), used);

    expect(result.status).toBe(409);
    expect(used.update).not.toHaveBeenCalled();
  });

  it('조회와 갱신 사이에 판정이 끝나도 이미 처리했다고 답한다', async () => {
    // 여기까지 왔으면 조건에 맞는 행이 없었다는 뜻입니다. 실패가 아니라
    // "네가 본 상태가 아니다"라는 답입니다.
    const result = await handleRevise(
      valid(),
      deps({ update: vi.fn(async () => ({ ok: true as const, changed: 0 })) }),
    );

    expect(result.status).toBe(409);
  });

  it('저장이 실패하면 이유를 화면에 옮기지 않는다', async () => {
    // 거절 사유에는 컬럼 이름과 제약 조건 이름이 들어 있습니다.
    const log = vi.fn();
    const result = await handleRevise(
      valid(),
      deps({
        update: vi.fn(async () => ({ ok: false as const, detail: 'places_name_check 위반' })),
        log,
      }),
    );

    expect(result.status).toBe(502);
    expect(result.body.message).not.toContain('places_name_check');
    expect(log).toHaveBeenCalledWith('places_name_check 위반');
  });
});
