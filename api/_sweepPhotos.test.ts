import { collectReferenced, MAX_PER_RUN, pickExpired } from './_sweepPhotos';

const now = new Date('2026-08-08T12:00:00.000Z');

/** 며칠 전을 ISO로. */
const daysAgo = (days: number) => new Date(now.getTime() - days * 86_400_000).toISOString();

const sweep = (objects: { path: string; createdAt?: string | null }[], referenced: string[] = []) =>
  pickExpired({ objects, referenced: new Set(referenced), now, ageDays: 7 });

describe('pickExpired', () => {
  it('오래됐고 아무도 안 가리키는 것을 지운다', () => {
    const chosen = sweep([{ path: '2026-07/버려진.jpg', createdAt: daysAgo(10) }]);

    expect(chosen).toEqual(['2026-07/버려진.jpg']);
  });

  it('아직 어린 것은 남긴다', () => {
    // 사진을 올려두고 글을 쓰는 중일 수 있습니다. 올리는 시점과 보내는
    // 시점 사이에는 사람이 글을 쓰는 시간만큼 창이 있습니다.
    const chosen = sweep([{ path: '2026-08/방금.jpg', createdAt: daysAgo(1) }]);

    expect(chosen).toEqual([]);
  });

  it('후기가 가리키면 아무리 오래돼도 남긴다', () => {
    // 관리자가 몇 달 뒤에 처리하는 대기 후기가 있을 수 있습니다.
    const chosen = sweep([{ path: '2026-01/대기중.jpg', createdAt: daysAgo(200) }], [
      '2026-01/대기중.jpg',
    ]);

    expect(chosen).toEqual([]);
  });

  it('만든 시각을 모르면 지우지 않는다', () => {
    // 나이를 모르면 판단의 근거가 없습니다. 전부 지우는 것보다 아무것도
    // 안 지우는 쪽이 낫습니다.
    const chosen = sweep([
      { path: '수상한.jpg' },
      { path: '빈칸.jpg', createdAt: '' },
      { path: '이상한글자.jpg', createdAt: '어제쯤' },
      { path: '널.jpg', createdAt: null },
    ]);

    expect(chosen).toEqual([]);
  });

  it('경계에 선 것은 지운다', () => {
    const chosen = sweep([{ path: '딱7일.jpg', createdAt: daysAgo(7) }]);

    expect(chosen).toEqual(['딱7일.jpg']);
  });

  it('오래된 것부터 지운다', () => {
    const chosen = sweep([
      { path: '중간.jpg', createdAt: daysAgo(20) },
      { path: '가장오래된.jpg', createdAt: daysAgo(90) },
      { path: '갓지난.jpg', createdAt: daysAgo(8) },
    ]);

    expect(chosen).toEqual(['가장오래된.jpg', '중간.jpg', '갓지난.jpg']);
  });

  it('한 번에 지우는 수를 묶어둔다', () => {
    const flood = Array.from({ length: MAX_PER_RUN + 50 }, (_, i) => ({
      path: `2026-06/${i}.jpg`,
      createdAt: daysAgo(30),
    }));

    const chosen = sweep(flood);

    // 남은 것은 다음 실행이 이어서 지웁니다. 크론은 매일 돕니다.
    expect(chosen).toHaveLength(MAX_PER_RUN);
  });
});

describe('collectReferenced', () => {
  it('행들이 가리키는 경로를 모은다', () => {
    const paths = collectReferenced([
      { photos: [{ path: 'a.jpg' }, { path: 'b.jpg' }] },
      { photos: [{ path: 'c.jpg' }] },
    ]);

    expect([...paths].sort()).toEqual(['a.jpg', 'b.jpg', 'c.jpg']);
  });

  it('모양이 어긋난 것에 걸려 넘어지지 않는다', () => {
    // photos는 jsonb라 무엇이든 들어 있을 수 있습니다. 여기서 예외가 나면
    // 쓸기가 통째로 멈추고, 멈춘 채로는 아무것도 안 지워집니다.
    const paths = collectReferenced([
      null,
      { photos: null },
      { photos: '문자열' },
      { photos: [null, 42, { path: 42 }, { path: '' }, {}] },
      { photos: [{ path: '살아남은.jpg' }] },
    ]);

    expect([...paths]).toEqual(['살아남은.jpg']);
  });

  it('행 목록이 아니면 빈 묶음이다', () => {
    expect(collectReferenced(null).size).toBe(0);
    expect(collectReferenced({ rows: [] }).size).toBe(0);
  });
});
