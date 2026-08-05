import { toReview, toReviews } from './review';

const row = (extra: Record<string, unknown> = {}) => ({
  id: 'r1',
  place_id: 'london-fields',
  body: '물놀이터는 6월 첫 주부터 열었어요.',
  photos: [],
  status: 'approved',
  created_at: '2026-06-18T09:00:00.000Z',
  ...extra,
});

describe('toReview', () => {
  it('행을 화면이 쓰는 모양으로 바꾼다', () => {
    expect(toReview(row())).toEqual({
      id: 'r1',
      placeId: 'london-fields',
      body: '물놀이터는 6월 첫 주부터 열었어요.',
      photos: [],
      status: 'approved',
      createdAt: '2026-06-18T09:00:00.000Z',
    });
  });

  it('본문 없는 행은 버린다', () => {
    // 사진이 있어도 무엇을 말하려는지 알 수 없습니다.
    expect(toReview(row({ body: '' }))).toBeNull();
    expect(toReview(row({ body: undefined }))).toBeNull();
  });

  it('어느 장소의 것인지 모르면 버린다', () => {
    // 붙일 자리가 없는 후기는 화면 어디에도 그릴 수 없습니다.
    expect(toReview(row({ place_id: null }))).toBeNull();
  });

  it('모르는 상태는 버린다', () => {
    // 통과시키면 승인되지 않은 글이 승인된 것처럼 다뤄집니다.
    expect(toReview(row({ status: 'draft' }))).toBeNull();
    expect(toReview(row({ status: undefined }))).toBeNull();
  });

  it('사진의 주소와 설명을 담는다', () => {
    const review = toReview(
      row({ photos: [{ url: 'https://x/1.jpg', alt: 'London Fields 놀이터' }] }),
    );

    expect(review?.photos).toEqual([{ url: 'https://x/1.jpg', alt: 'London Fields 놀이터' }]);
  });

  it('주소 없는 사진은 뺀다', () => {
    const review = toReview(row({ photos: [{ alt: '설명만 있음' }, { url: 'https://x/2.jpg' }] }));

    // 그릴 수 없는 사진이 배열에 남으면 목록에 빈 칸이 생깁니다.
    expect(review?.photos).toEqual([{ url: 'https://x/2.jpg', alt: '' }]);
  });

  it('크기를 아는 사진만 크기를 담는다', () => {
    const review = toReview(
      row({
        photos: [
          { url: 'https://x/1.jpg', alt: '', width: 240, height: 180 },
          { url: 'https://x/2.jpg', alt: '', width: 0, height: -5 },
          { url: 'https://x/3.jpg', alt: '', width: '240' },
        ],
      }),
    );

    // 브라우저가 내려받기 전에 자리를 잡아야 사진이 뜰 때 아래 글이 안 밀립니다.
    expect(review?.photos[0]).toEqual({
      url: 'https://x/1.jpg',
      alt: '',
      width: 240,
      height: 180,
    });
    // 틀린 값으로 자리를 잡느니 안 잡는 편이 낫습니다.
    expect(review?.photos[1]).not.toHaveProperty('width');
    expect(review?.photos[1]).not.toHaveProperty('height');
    expect(review?.photos[2]).not.toHaveProperty('width');
  });

  it('사진 칸이 배열이 아니면 빈 목록으로 본다', () => {
    expect(toReview(row({ photos: null }))?.photos).toEqual([]);
    expect(toReview(row({ photos: '사진' }))?.photos).toEqual([]);
  });

  it('행이 아닌 것을 받으면 버린다', () => {
    expect(toReview(null)).toBeNull();
    expect(toReview('후기')).toBeNull();
  });
});

describe('toReviews', () => {
  it('모양이 어긋난 것만 빼고 나머지를 담는다', () => {
    const reviews = toReviews([row(), row({ id: 'r2', body: '' }), row({ id: 'r3' })]);

    // 한 줄이 깨졌다고 목록 전체를 버리면, 후기가 통째로 안 보입니다.
    expect(reviews.map((review) => review.id)).toEqual(['r1', 'r3']);
  });

  it('배열이 아니면 빈 목록을 준다', () => {
    expect(toReviews({ message: '오류' })).toEqual([]);
    expect(toReviews(null)).toEqual([]);
  });
});
