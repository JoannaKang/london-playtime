import { handleSubmit, readPlaceRow } from './_submitPlace';
import { validateDraft } from '../src/shared/validateDraft';
import { INITIAL_ATTRIBUTES, INITIAL_CATEGORIES } from '../src/shared/taxonomy';
import type { PlaceRow } from './_supabase';

/** 폼이 실제로 만들어 보내는 모양입니다. */
const valid = {
  location: { lat: 51.5128, lng: -0.1274 },
  name: 'Dishoom Covent Garden',
  address: '12 Upper St Martins Lane, London WC2H 9FB',
  categorySlug: 'restaurant',
  summary: '유모차 끌고 들어가도 아무도 눈치 안 주고, 하이체어도 넉넉해요.',
  attributes: { highChair: true },
};

const accepting = () => vi.fn(async () => ({ ok: true as const }));

const submit = (body: unknown, insert = accepting()) =>
  handleSubmit(body, { insert }).then((response) => ({ response, insert }));

describe('handleSubmit', () => {
  it('제대로 된 제출을 저장한다', async () => {
    const { response, insert } = await submit(valid);

    expect(response.status).toBe(201);
    expect(insert).toHaveBeenCalledOnce();
  });

  it('좌표를 컬럼 두 개로 나눠 넣는다', async () => {
    const { insert } = await submit(valid);

    const [row] = insert.mock.calls[0] as unknown as [PlaceRow];
    expect(row.lat).toBe(51.5128);
    expect(row.lng).toBe(-0.1274);
    expect(row.category_slug).toBe('restaurant');
  });

  it('status를 보내와도 담지 않는다', async () => {
    const { insert } = await submit({ ...valid, status: 'approved', id: 'mine' });

    // 익명 제출이 승인 상태를 정할 수 있으면 승인 절차 자체가 없는 것과
    // 같습니다. 타입에 자리가 없고, 여기서도 옮겨 담지 않습니다.
    const [row] = insert.mock.calls[0] as unknown as [PlaceRow];
    expect(row).not.toHaveProperty('status');
    expect(row).not.toHaveProperty('id');
  });

  it('정의에 있는 속성만 담는다', async () => {
    const { insert } = await submit(valid);

    // validateAttributes를 지나지 않고 저장되는 길이 있으면 안 됩니다.
    const [row] = insert.mock.calls[0] as unknown as [PlaceRow];
    expect(row.attributes).toEqual({ highChair: true });
  });

  it('정의에 없는 키를 심으면 통째로 거절한다', async () => {
    const { response, insert } = await submit({
      ...valid,
      attributes: { highChair: true, 아무거나: '심어보기' },
    });

    // 조용히 버리지 않습니다. 정의에 없는 키가 왔다는 건 우리 폼이 만든
    // 요청이 아니라는 뜻이고, 그러면 나머지도 믿을 이유가 없습니다.
    expect(response.status).toBe(400);
    expect(insert).not.toHaveBeenCalled();
  });

  it('폼을 거치지 않은 요청도 같은 검사를 받는다', async () => {
    const { response, insert } = await submit({ ...valid, summary: '좋아요' });

    // 화면의 검증은 사용자를 돕는 것이지 방어가 아닙니다.
    expect(response.status).toBe(400);
    expect(insert).not.toHaveBeenCalled();
  });

  it('서비스 범위 밖 좌표를 거절한다', async () => {
    const { response } = await submit({ ...valid, location: { lat: 55.9533, lng: -3.1883 } });

    // 에든버러입니다.
    expect(response.status).toBe(400);
  });

  it('광고 링크를 거절한다', async () => {
    const { response } = await submit({
      ...valid,
      summary: '저희 가게 놀러오세요 https://example.co.uk 에서 예약하세요',
    });

    expect(response.status).toBe(400);
  });

  it('오류는 한국어 한 줄로만 알려준다', async () => {
    const { response } = await submit({ ...valid, name: '' });

    // 폼이 이미 칸마다 붙여 보여줬는데 여기까지 왔다면 폼을 거치지 않은
    // 요청이고, 그쪽에 목록을 줄 이유가 없습니다.
    expect(response.body.message).toMatch(/[가-힣]/);
  });

  it('문자열이 아닌 값이 와도 예외로 죽지 않는다', async () => {
    const { response } = await submit({ ...valid, name: 42, summary: null });

    // validateDraft는 문자열이 온다고 믿고 trim()을 부릅니다. 그 전제가
    // 여기서는 성립하지 않습니다.
    expect(response.status).toBe(400);
  });

  it('좌표가 숫자가 아니면 위치를 안 정한 것으로 본다', async () => {
    const { response } = await submit({ ...valid, location: { lat: '51.5', lng: '-0.1' } });

    // 지도에 찍을 수 없는 장소가 저장되면 안 됩니다.
    expect(response.status).toBe(400);
  });

  it('본문이 객체가 아니면 읽지 못했다고 답한다', async () => {
    expect((await submit('그냥 문자열')).response.status).toBe(400);
    expect((await submit(null)).response.status).toBe(400);
    expect((await submit([valid])).response.status).toBe(400);
  });

  it('저장에 실패하면 사유를 감추고 다시 보내라고 한다', async () => {
    const failing = vi.fn(async () => ({
      ok: false as const,
      detail: '42501: new row violates row-level security policy for table "places"',
    }));
    const log = vi.fn();

    const response = await handleSubmit(valid, { insert: failing, log });

    // 컬럼 이름과 제약 조건 이름이 들어 있어서 그대로 보여주면 데이터베이스
    // 구조를 알려주게 됩니다. 그 문장을 보는 사람이 곧 공격자일 수 있습니다.
    expect(response.status).toBe(502);
    expect(response.body.message).not.toMatch(/places|policy/);
    expect(log).toHaveBeenCalledWith(expect.stringContaining('row-level security'));
  });

  /*
   * 화면이 보내는 것을 서버가 그대로 읽는지.
   *
   * 한 번 어긋났습니다. ValidatedDraft가 links 배열을 싣고 서버는 link
   * 문자열을 찾아서, 새 장소에 적은 링크가 조용히 사라졌습니다. 오류도
   * 안 났습니다 -- 서버는 "안 적었나 보다"로 읽었으니까요.
   *
   * 양쪽 단위 테스트는 둘 다 초록이었습니다. 각자 자기 모양만 봤으니까요.
   * 그래서 여기서는 validateDraft가 실제로 만든 값을 그대로 넘깁니다.
   */
  it('화면이 만든 값을 그대로 받아 저장한다', async () => {
    const insert = vi.fn(async () => ({ ok: true as const }));
    const { value } = validateDraft(
      {
        location: { lat: 51.5, lng: -0.1 },
        name: 'Mini Mozart',
        address: 'SW11 5TN',
        categorySlug: 'class',
        summary: '매주 악기 하나를 테마로 노래하고 동화구연도 해줘요.',
        link: 'https://www.instagram.com/reel/Abc/?igsh=xyz',
        attributes: {},
      },
      INITIAL_CATEGORIES,
      INITIAL_ATTRIBUTES,
    );

    // 폼이 통과시킨 값입니다. 여기서 null이면 아래 검사가 의미 없어집니다.
    expect(value).not.toBeNull();

    await handleSubmit(JSON.parse(JSON.stringify(value)) as unknown, { insert });

    const row = (insert.mock.calls[0] as unknown as [{ links: unknown }])[0];
    // 꼬리표를 떼고 배열로 만드는 일은 저장하는 쪽이 합니다.
    expect(row.links).toEqual([
      { url: 'https://www.instagram.com/reel/Abc/', kind: 'video' },
    ]);
  });
});

describe('readPlaceRow', () => {
  it('통과한 것을 테이블 모양으로 바꾼다', async () => {
    const ready = readPlaceRow(valid);

    expect(ready.ok).toBe(true);
    // 좌표는 한 칸이 아니라 두 컬럼입니다. 여기가 전선의 모양과 테이블의
    // 모양이 갈리는 자리입니다.
    expect(ready).toMatchObject({
      row: { name: 'Dishoom Covent Garden', lat: 51.5128, lng: -0.1274, category_slug: 'restaurant' },
    });
  });

  it('통과하지 못하면 한국어 사유를 돌려준다', async () => {
    const ready = readPlaceRow({ ...valid, name: '' });

    // 관리자 직접 등록도 이 함수를 지납니다. 검증을 두 벌로 두면 한쪽만
    // 고쳐지고, 그 한쪽이 검증 없이 저장되는 길이 됩니다.
    expect(ready.ok).toBe(false);
    expect(ready).toMatchObject({ message: expect.stringContaining('이름') });
  });

  it('묶음이 아니면 읽지 못했다고 답한다', async () => {
    expect(readPlaceRow('장소를 넣어줘')).toEqual({
      ok: false,
      message: '보낸 내용을 읽지 못했어요.',
    });
  });
});
