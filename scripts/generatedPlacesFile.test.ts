import { CURRENT_PLACE_SCHEMA_VERSION, type Place } from '../src/shared/place';
import { parseGeneratedPlaces, renderGeneratedPlaces } from './generatedPlacesFile';

const place = (id: string): Place => ({
  id,
  schemaVersion: CURRENT_PLACE_SCHEMA_VERSION,
  name: 'Young V&A',
  address: 'Cambridge Heath Road, London E2 9PA',
  location: { lat: 51.5296, lng: -0.0553 },
  categorySlug: 'museum',
  summary: '아이가 직접 만지고 놀 수 있어요',
  attributes: { liftAccess: 'lift', changingTable: true, ageBands: ['baby', 'toddler'] },
  tags: ['실내'],
  photos: [],
  status: 'approved',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-02-01T00:00:00.000Z',
});

describe('생성 파일 읽고 쓰기', () => {
  it('쓴 그대로 다시 읽어낸다', () => {
    // 이 왕복이 깨지면 시각 유지가 조용히 멈춥니다. 오류는 나지 않습니다.
    const places = [place('a'), place('b')];

    expect(parseGeneratedPlaces(renderGeneratedPlaces(places))).toEqual(places);
  });

  it('타입 표기의 대괄호를 배열 시작으로 착각하지 않는다', () => {
    // Place[] 의 대괄호가 파일에서 먼저 나옵니다.
    const text = renderGeneratedPlaces([place('a')]);

    expect(text).toContain('Place[]');
    expect(parseGeneratedPlaces(text)).toHaveLength(1);
  });

  it('빈 목록도 왕복한다', () => {
    expect(parseGeneratedPlaces(renderGeneratedPlaces([]))).toEqual([]);
  });

  it('직접 고치지 말라는 안내를 파일 맨 위에 남긴다', () => {
    expect(renderGeneratedPlaces([]).startsWith('// 이 파일은')).toBe(true);
  });

  it('파일이 없던 형식이면 빈 목록으로 시작한다', () => {
    expect(parseGeneratedPlaces('')).toEqual([]);
    expect(parseGeneratedPlaces('아무 내용')).toEqual([]);
  });

  it('내용이 깨져 있어도 터지지 않는다', () => {
    const broken = 'export const IMPORTED_PLACES: Place[] = [{ 깨진 ];';

    expect(parseGeneratedPlaces(broken)).toEqual([]);
  });
});
