import { CURRENT_PLACE_SCHEMA_VERSION, type Place } from '../src/shared/place';
import { mergeTimestamps } from './mergeTimestamps';

const OLD = '2026-01-01T00:00:00.000Z';
const NOW = '2026-08-01T00:00:00.000Z';

const place = (overrides: Partial<Place> & { id: string }): Place => ({
  schemaVersion: CURRENT_PLACE_SCHEMA_VERSION,
  name: overrides.id,
  address: 'London',
  location: { lat: 51.5, lng: -0.1 },
  categorySlug: 'cafe',
  summary: '추천 이유',
  attributes: {},
  tags: [],
  photos: [],
  status: 'approved',
  createdAt: NOW,
  updatedAt: NOW,
  ...overrides,
});

describe('mergeTimestamps', () => {
  it('내용이 그대로면 시각도 그대로 둔다', () => {
    // 한 곳만 고쳤는데 전체 diff가 뒤집히면 무엇이 바뀌었는지 볼 수 없습니다.
    const previous = [place({ id: 'a', createdAt: OLD, updatedAt: OLD })];

    const merged = mergeTimestamps([place({ id: 'a' })], previous, NOW);

    expect(merged[0]).toMatchObject({ createdAt: OLD, updatedAt: OLD });
  });

  it('내용이 바뀌면 수정 시각만 갱신한다', () => {
    const previous = [place({ id: 'a', summary: '예전 이유', createdAt: OLD, updatedAt: OLD })];

    const merged = mergeTimestamps([place({ id: 'a', summary: '새 이유' })], previous, NOW);

    expect(merged[0]).toMatchObject({ createdAt: OLD, updatedAt: NOW });
  });

  it('처음 등록된 시각은 계속 유지한다', () => {
    const previous = [place({ id: 'a', tags: [], createdAt: OLD, updatedAt: OLD })];

    const merged = mergeTimestamps([place({ id: 'a', tags: ['야외'] })], previous, NOW);

    expect(merged[0].createdAt).toBe(OLD);
  });

  it('속성만 바뀌어도 수정으로 본다', () => {
    const previous = [place({ id: 'a', createdAt: OLD, updatedAt: OLD })];

    const merged = mergeTimestamps([place({ id: 'a', attributes: { highChair: true } })], previous, NOW);

    expect(merged[0].updatedAt).toBe(NOW);
  });

  it('새로 들어온 장소는 지금 시각을 쓴다', () => {
    const merged = mergeTimestamps([place({ id: 'new' })], [], NOW);

    expect(merged[0]).toMatchObject({ createdAt: NOW, updatedAt: NOW });
  });

  it('시트에서 빠진 장소는 결과에 남기지 않는다', () => {
    const previous = [place({ id: 'gone', createdAt: OLD, updatedAt: OLD })];

    const merged = mergeTimestamps([place({ id: 'a' })], previous, NOW);

    expect(merged.map((p) => p.id)).toEqual(['a']);
  });
});
