import { toPlaceLinks, toPlaceRecord, toPlaceRecords } from './placeRow';

/** Supabase가 돌려주는 모양 그대로입니다. */
const row = {
  id: '37eb2ee8',
  schema_version: 1,
  name: 'Scenery',
  address: '171 Union St, London SE1 0LN, UK',
  lat: 51.50366,
  lng: -0.0993,
  category_slug: 'cafe',
  summary: '스페셜티커피 종류가 다양하고 테이블 간격이 넓어요.',
  attributes: { highChair: true },
  tags: [],
  photos: [],
  status: 'pending',
  created_at: '2026-08-04T07:31:10.261125+00:00',
  updated_at: '2026-08-04T07:31:10.261125+00:00',
};

describe('toPlaceRecord', () => {
  it('마지막 확인 시각을 읽는다', () => {
    const place = toPlaceRecord({ ...row, facts_checked_at: '2026-08-04T07:31:10.261Z' });

    expect(place?.factsCheckedAt).toBe('2026-08-04T07:31:10.261Z');
  });

  it('그 칸이 없어도 장소는 그대로 만든다', () => {
    const place = toPlaceRecord(row);

    /*
     * 07_facts_checked.sql을 아직 안 돌린 데이터베이스가 있을 수 있습니다.
     * 확인 시각을 모른다고 장소가 지도에서 빠질 이유는 없습니다.
     */
    expect(place).not.toBeNull();
    expect(place).not.toHaveProperty('factsCheckedAt');
  });

  it('컬럼 이름을 화면이 쓰는 이름으로 바꾼다', () => {
    const record = toPlaceRecord(row);

    // 이 경계를 한 군데로 모으지 않으면 category_slug와 categorySlug가
    // 코드 여기저기에 섞여 나타납니다.
    expect(record).toMatchObject({
      id: '37eb2ee8',
      categorySlug: 'cafe',
      createdAt: '2026-08-04T07:31:10.261125+00:00',
      status: 'pending',
    });
  });

  it('좌표 두 칸을 하나로 묶는다', () => {
    expect(toPlaceRecord(row)?.location).toEqual({ lat: 51.50366, lng: -0.0993 });
  });

  it('좌표가 없으면 버린다', () => {
    // 좌표 없는 장소는 지도에 찍을 수 없어서 이 서비스에 존재할 수 없습니다.
    expect(toPlaceRecord({ ...row, lat: null })).toBeNull();
    expect(toPlaceRecord({ ...row, lng: '−0.09' })).toBeNull();
  });

  it('이름이나 카테고리가 비면 버린다', () => {
    expect(toPlaceRecord({ ...row, name: '' })).toBeNull();
    expect(toPlaceRecord({ ...row, category_slug: null })).toBeNull();
  });

  it('모르는 상태는 버린다', () => {
    // 승인되지 않은 것이 승인된 것처럼 다뤄지면 안 됩니다.
    expect(toPlaceRecord({ ...row, status: 'whatever' })).toBeNull();
    expect(toPlaceRecord({ ...row, status: undefined })).toBeNull();
  });

  it('관리자만 보는 값은 있을 때만 담는다', () => {
    const bare = toPlaceRecord(row);
    expect(bare).not.toHaveProperty('geocodedAddress');
    expect(bare).not.toHaveProperty('reviewNote');

    const reviewed = toPlaceRecord({
      ...row,
      geocoded_address: '171 Union St, London SE1 0LN, UK',
      review_note: 'duplicate',
    });
    expect(reviewed).toMatchObject({
      geocodedAddress: '171 Union St, London SE1 0LN, UK',
      reviewNote: 'duplicate',
    });
  });

  it('빈 문자열은 없는 것으로 본다', () => {
    // undefined를 값으로 넣지 않습니다. "없음"과 "모름"을 키의 유무로
    // 나타내는 규칙을 다른 곳에서 흐리면 안 됩니다.
    expect(toPlaceRecord({ ...row, geocoded_address: '' })).not.toHaveProperty('geocodedAddress');
  });

  it('속성이 어긋나 있어도 무너지지 않는다', () => {
    expect(toPlaceRecord({ ...row, attributes: null })?.attributes).toEqual({});
    expect(toPlaceRecord({ ...row, attributes: ['배열'] })?.attributes).toEqual({});
    expect(toPlaceRecord({ ...row, tags: 'cafe' })?.tags).toEqual([]);
  });

  it('주소 없는 사진은 그리지 않는다', () => {
    const record = toPlaceRecord({
      ...row,
      photos: [{ url: 'https://example.com/a.jpg', alt: '입구' }, { alt: '주소가 없음' }, null],
    });

    expect(record?.photos).toEqual([{ url: 'https://example.com/a.jpg', alt: '입구' }]);
  });

  it('객체가 아니면 버린다', () => {
    expect(toPlaceRecord(null)).toBeNull();
    expect(toPlaceRecord('행이 아닙니다')).toBeNull();
  });
});

describe('toPlaceRecords', () => {
  it('어긋난 행만 빼고 나머지는 살린다', () => {
    // 한 행이 깨졌다고 목록 전체가 사라지면 관리자는 아무것도 못 합니다.
    const records = toPlaceRecords([row, { ...row, id: '두번째' }, { ...row, lat: null }]);

    expect(records.map((record) => record.id)).toEqual(['37eb2ee8', '두번째']);
  });

  it('배열이 아니면 빈 목록으로 본다', () => {
    expect(toPlaceRecords({ message: '오류' })).toEqual([]);
  });
});

describe('toPlaceRecord 링크', () => {
  const row = {
    id: 'a',
    name: 'Scenery',
    category_slug: 'cafe',
    lat: 51.5,
    lng: -0.1,
    status: 'approved',
  };

  it('링크를 화면이 쓰는 모양으로 옮긴다', () => {
    const record = toPlaceRecord({
      ...row,
      links: [{ url: 'https://x.com/a', kind: 'page', thumbPath: 'p/1.jpg', title: '제목' }],
    });

    expect(record?.links).toEqual([
      { url: 'https://x.com/a', kind: 'page', thumbPath: 'p/1.jpg', title: '제목' },
    ]);
  });

  it('컬럼이 없어도 장소는 그려진다', () => {
    // 09_links.sql을 아직 안 돌린 데이터베이스가 있을 수 있습니다.
    // 링크 한 칸 때문에 장소가 지도에서 빠질 이유가 없습니다.
    expect(toPlaceRecord(row)?.links).toEqual([]);
  });

  it('주소 없는 원소는 버린다', () => {
    // 그릴 수 없는 것을 남기면 시트에 빈 카드가 하나 서 있게 됩니다.
    const record = toPlaceRecord({ ...row, links: [{ kind: 'video' }, { url: 'https://x.com/a' }] });

    expect(record?.links).toHaveLength(1);
  });

  it('못 믿을 kind는 호스트로 다시 판단한다', () => {
    // 화면이 'video'를 믿고 재생 표시를 얹는데 그게 카운슬 사이트면
    // 눌러도 영상이 없습니다.
    const record = toPlaceRecord({
      ...row,
      links: [{ url: 'https://hackney.gov.uk/x', kind: '아무거나' }],
    });

    expect(record?.links?.[0].kind).toBe('page');
  });

  it('없는 칸은 키째로 비운다', () => {
    const record = toPlaceRecord({ ...row, links: [{ url: 'https://x.com/a' }] });

    // undefined를 값으로 넣지 않습니다. 없는 것과 빈 것은 다릅니다.
    expect('thumbPath' in (record?.links?.[0] ?? {})).toBe(false);
  });
});

describe('toPlaceLinks', () => {
  const link = (url: string) => toPlaceLinks([{ url, kind: 'page' }]);

  it('평범한 주소는 그대로 통과한다', () => {
    expect(link('https://www.instagram.com/reel/abc/')).toHaveLength(1);
  });

  it('실행되는 스킴을 버린다', () => {
    /*
     * 이 값은 곧장 시트의 a 태그 href로 들어갑니다. 저장할 때 이미
     * 걸렀지만, 여기가 읽는 것은 사용자가 보낸 값이 아니라 데이터베이스에
     * 있는 값입니다 -- 대시보드에서 한 줄 고치는 길이 늘 열려 있습니다.
     */
    expect(link('javascript:alert(1)')).toEqual([]);
    expect(link('data:text/html,<script>alert(1)</script>')).toEqual([]);
    expect(link('vbscript:msgbox(1)')).toEqual([]);
  });

  it('주소 모양이 아닌 것도 버린다', () => {
    expect(link('그냥 글자')).toEqual([]);
    expect(link('https://')).toEqual([]);
  });

  it('성한 것과 이상한 것이 섞여 오면 성한 것만 남긴다', () => {
    const links = toPlaceLinks([
      { url: 'javascript:alert(1)' },
      { url: 'https://www.hackney.gov.uk/libraries' },
    ]);

    expect(links).toHaveLength(1);
    expect(links[0].url).toBe('https://www.hackney.gov.uk/libraries');
  });
});
