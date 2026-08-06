import { handleAdminSubmit } from './_adminSubmit';
import type { PlaceLink } from '../src/shared/placeLink';
import type { InsertResult, PlaceRow } from './_supabase';

/** 폼이 실제로 만들어 보내는 모양입니다. */
const valid = {
  location: { lat: 51.5128, lng: -0.1274 },
  name: 'Dishoom Covent Garden',
  address: '12 Upper St Martins Lane, London WC2H 9FB',
  categorySlug: 'restaurant',
  summary: '유모차 끌고 들어가도 아무도 눈치 안 주고, 하이체어도 넉넉해요.',
  link: '',
  attributes: {},
};

const saved = (): { rows: PlaceRow[]; times: string[]; insert: AdminInsert } => {
  const rows: PlaceRow[] = [];
  const times: string[] = [];
  return {
    rows,
    times,
    insert: async (row, now) => {
      rows.push(row);
      times.push(now);
      return { ok: true };
    },
  };
};

type AdminInsert = (row: PlaceRow, now: string) => Promise<InsertResult>;

describe('handleAdminSubmit', () => {
  it('바로 저장하고 지도에 올렸다고 답한다', async () => {
    const store = saved();

    const response = await handleAdminSubmit(valid, { insert: store.insert });

    expect(response.status).toBe(201);
    // 승인 줄을 건너뛰었으므로 "확인하고 올릴게요"가 아닙니다. 문구가
    // 사실과 다르면 관리자는 승인 화면을 또 열어보게 됩니다.
    expect(response.body.message).toBe('지도에 올렸어요.');
    expect(store.rows[0].name).toBe('Dishoom Covent Garden');
  });

  it('판정 시각을 저장 함수에 넘긴다', async () => {
    const store = saved();

    await handleAdminSubmit(valid, {
      insert: store.insert,
      now: () => '2026-08-06T09:00:00.000Z',
    });

    expect(store.times[0]).toBe('2026-08-06T09:00:00.000Z');
  });

  it('관리자가 보냈어도 내용은 그대로 믿지 않는다', async () => {
    const store = saved();

    const response = await handleAdminSubmit(
      { ...valid, location: null },
      { insert: store.insert },
    );

    // 신뢰하는 것은 "관리자에게서 왔다"는 사실 하나뿐입니다. 그것이 "보낸
    // 값이 올바르다"를 뜻하지는 않습니다 -- 좌표 없는 장소는 관리자가
    // 보내도 지도에 못 찍습니다.
    expect(response.status).toBe(400);
    expect(store.rows).toHaveLength(0);
  });

  it('링크가 있으면 썸네일을 붙여 저장한다', async () => {
    const store = saved();
    const attachThumbs = vi.fn(async (links: PlaceLink[]) =>
      links.map((link) => ({ ...link, thumbPath: '2026-08/a.jpg' })),
    );

    await handleAdminSubmit(
      { ...valid, link: 'https://www.instagram.com/reel/Abc/' },
      { insert: store.insert, attachThumbs },
    );

    // 승인을 건너뛰면 승인 시점에 걸어둔 썸네일 수집도 함께 건너뜁니다.
    // 그대로 두면 관리자가 넣은 장소만 링크 카드가 비어 있습니다.
    expect(store.rows[0].links[0].thumbPath).toBe('2026-08/a.jpg');
  });

  it('링크가 없으면 남의 서버를 두드리지 않는다', async () => {
    const store = saved();
    const attachThumbs = vi.fn(async (links: PlaceLink[]) => links);

    await handleAdminSubmit(valid, { insert: store.insert, attachThumbs });

    expect(attachThumbs).not.toHaveBeenCalled();
  });

  it('썸네일을 못 받아도 등록은 진행한다', async () => {
    const store = saved();
    const attachThumbs = async () => {
      throw new Error('인스타가 응답하지 않습니다');
    };

    const response = await handleAdminSubmit(
      { ...valid, link: 'https://www.instagram.com/reel/Abc/' },
      { insert: store.insert, attachThumbs },
    );

    // 여기서 멈추면 인스타가 잠깐 느린 날 장소를 하나도 못 넣습니다.
    expect(response.status).toBe(201);
    expect(store.rows[0].links[0].url).toBe('https://www.instagram.com/reel/Abc/');
    expect(store.rows[0].links[0].thumbPath).toBeUndefined();
  });

  it('저장에 실패하면 사유를 로그에만 남긴다', async () => {
    const log = vi.fn();

    const response = await handleAdminSubmit(valid, {
      insert: async () => ({ ok: false, detail: 'places_category_slug_fkey 위반' }),
      log,
    });

    expect(response.status).toBe(502);
    // 컬럼 이름이나 제약 조건 이름이 들어 있어서 데이터베이스 구조를
    // 알려주게 됩니다.
    expect(response.body.message).not.toContain('fkey');
    expect(log).toHaveBeenCalledWith('places_category_slug_fkey 위반');
  });
});
