import { readFileSync } from 'node:fs';

import { INITIAL_ATTRIBUTES, INITIAL_CATEGORIES } from '../src/shared/taxonomy';
import { parseCsv, toRecords } from './csv';
import { placesFromRecords } from './placesFromRecords';

const NOW = '2026-08-01T00:00:00.000Z';

const HEADER = 'name,address,lat,lng,category,summary,tags,strollerIndoor,highChair,liftAccess';
const CAFE_ROW = "Gail's,64 Hampstead High St,51.5561,-0.1781,카페,유모차 자리가 넓어요,,매장 안까지 가능,Y,";

const importCsv = (csv: string) =>
  placesFromRecords(toRecords(parseCsv(csv)), INITIAL_CATEGORIES, INITIAL_ATTRIBUTES, NOW);

describe('placesFromRecords', () => {
  it('올바른 줄을 장소로 바꾼다', () => {
    const { places, issues } = importCsv(`${HEADER}\n${CAFE_ROW}`);

    expect(issues).toEqual([]);
    expect(places[0]).toMatchObject({
      name: "Gail's",
      categorySlug: 'cafe',
      location: { lat: 51.5561, lng: -0.1781 },
      summary: '유모차 자리가 넓어요',
      status: 'approved',
    });
  });

  it('한국어 카테고리 이름과 선택지를 그대로 읽는다', () => {
    const { places } = importCsv(`${HEADER}\n${CAFE_ROW}`);

    expect(places[0].attributes).toMatchObject({ strollerIndoor: 'welcome', highChair: true });
  });

  it('이름에서 id를 만든다', () => {
    const { places } = importCsv(`${HEADER}\n${CAFE_ROW}`);

    expect(places[0].id).toBe('gail-s');
  });

  it('빈 칸은 속성에 넣지 않는다', () => {
    const { places } = importCsv(`${HEADER}\n${CAFE_ROW}`);

    // 모른다는 것과 "없다"는 것은 다릅니다.
    expect(places[0].attributes).not.toHaveProperty('changingTable');
  });

  it('카테고리에 없는 속성 칸은 무시한다', () => {
    // 카페 줄에 뮤지엄용 엘리베이터 칸이 채워져 있어도 카페에 넣지 않습니다.
    const row = CAFE_ROW.replace(/,$/, ',엘리베이터 있음');
    const { places, issues } = importCsv(`${HEADER}\n${row}`);

    expect(issues).toEqual([]);
    expect(places[0].attributes).not.toHaveProperty('liftAccess');
  });

  it('필수 값이 비면 몇 번째 줄인지 알려준다', () => {
    const { places, issues } = importCsv(`${HEADER}\n,64 Hampstead High St,51.55,-0.17,카페,이유,,,,`);

    expect(places).toEqual([]);
    expect(issues[0]).toMatchObject({ line: 2 });
    expect(issues[0].message).toContain('이름');
  });

  it('모르는 카테고리를 알려준다', () => {
    const { issues } = importCsv(`${HEADER}\n${CAFE_ROW.replace('카페', '술집')}`);

    expect(issues[0].message).toContain('술집');
  });

  it('다른 도시 좌표를 거른다', () => {
    const paris = CAFE_ROW.replace('51.5561,-0.1781', '48.8566,2.3522');
    const { places, issues } = importCsv(`${HEADER}\n${paris}`);

    expect(places).toEqual([]);
    expect(issues[0].message).toContain('좌표');
  });

  it('위도와 경도를 바꿔 넣으면 거른다', () => {
    // 좌표를 복사하다 순서를 뒤집는 실수가 잦습니다.
    const swapped = CAFE_ROW.replace('51.5561,-0.1781', '-0.1781,51.5561');
    const { places } = importCsv(`${HEADER}\n${swapped}`);

    expect(places).toEqual([]);
  });

  it('숫자가 아닌 좌표를 거른다', () => {
    const { issues } = importCsv(`${HEADER}\n${CAFE_ROW.replace('51.5561', '북위 51도')}`);

    expect(issues[0].message).toContain('좌표');
  });

  it('잘못 쓴 선택지는 쓸 수 있는 값을 알려준다', () => {
    const { issues } = importCsv(`${HEADER}\n${CAFE_ROW.replace('매장 안까지 가능', '가끔')}`);

    expect(issues[0].message).toContain('매장 안까지 가능');
  });

  it('id가 겹치면 알려준다', () => {
    const { places, issues } = importCsv(`${HEADER}\n${CAFE_ROW}\n${CAFE_ROW}`);

    expect(places).toHaveLength(1);
    expect(issues[0].message).toContain('겹칩니다');
  });

  it('문제 있는 줄만 빼고 나머지는 가져온다', () => {
    // 스무 곳을 넣다가 오타 하나에 처음부터 다시 하게 두면 안 됩니다.
    const broken = CAFE_ROW.replace('카페', '술집').replace("Gail's", 'Broken');
    const { places, issues } = importCsv(`${HEADER}\n${broken}\n${CAFE_ROW}`);

    expect(places.map((place) => place.name)).toEqual(["Gail's"]);
    expect(issues).toHaveLength(1);
  });

  it('data/places.csv의 카테고리 이름이 전부 분류에 붙는다', () => {
    /*
     * findCategory가 슬러그 "또는" 라벨로 찾습니다. 라벨을 바꾸는 날 시트에
     * 한국어로 적어둔 행이 조용히 빠지는데, 가져오기를 실제로 돌려보기 전에는
     * 아무 데서도 안 보입니다. 「베이비 클래스」를 「클래스·공연」으로 바꿀 때
     * 실제로 걸릴 뻔했습니다.
     */
    // import.meta.url은 jsdom에서 http 주소라 파일로 못 엽니다. vitest는
    // 저장소 뿌리에서 도니까 거기서부터의 경로로 찾습니다.
    const csv = readFileSync('data/places.csv', 'utf8');
    const { issues } = importCsv(csv);

    expect(issues.filter((issue) => issue.message.includes('카테고리를 알 수 없습니다'))).toEqual(
      [],
    );
  });

  it('태그를 나눠 담는다', () => {
    const { places } = importCsv(`${HEADER}\n${CAFE_ROW.replace(',,매장', ',브런치|야외,매장')}`);

    expect(places[0].tags).toEqual(['브런치', '야외']);
  });
});
