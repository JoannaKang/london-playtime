import { toPlaceRecord, toPlaceRecords } from './placeRow';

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
