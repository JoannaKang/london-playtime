import { readSupabaseConfig, type SupabaseConfig, type SupabaseEnv } from '../data/supabaseConfig';
import { toPlaceRecords } from '../shared/placeRow';
import type { Place } from '../shared/place';

/**
 * 지도가 볼 장소를 가져옵니다.
 *
 * 브라우저가 Supabase로 곧장 갑니다. 서버 함수를 거치지 않습니다 — 읽기에는
 * 판단할 것이 없고, 함수를 하나 두면 그만큼 느려지고 그만큼 고장 날 곳이
 * 늘어납니다. 쓰기는 반대입니다. 제출은 반드시 서버를 지나야 하고, 공개 키에
 * 쓰기 권한이 없는 것이 그 보장입니다.
 *
 * status=eq.approved를 붙이지만 이건 예의일 뿐입니다. 진짜 방어선은
 * 데이터베이스에 있습니다 — 정책 「승인된 장소는 누구나 읽는다」가
 * using (status = 'approved')라서, 이 조건을 빼고 물어봐도 승인된 것만
 * 돌아옵니다. usePlaces가 받은 뒤 한 번 더 거르는 것까지 세 겹입니다.
 *
 * 관리자만 보는 칸은 아예 요청하지 않습니다. 정책이 미승인 행을 막아주니
 * review_note가 새어 나갈 일은 없지만, 안 받는 것과 못 받는 것 중에는
 * 안 받는 쪽이 낫습니다.
 */
const COLUMNS = [
  'id',
  'schema_version',
  'name',
  'address',
  'lat',
  'lng',
  'category_slug',
  'summary',
  'attributes',
  'tags',
  'photos',
  'status',
  'created_at',
  'updated_at',
  /*
   * 이 칸을 요청하려면 07_facts_checked.sql이 먼저 돌아 있어야 합니다.
   * 없는 컬럼을 달라고 하면 PostgREST가 조회를 통째로 거절해서 지도가
   * 통째로 빕니다 -- 한 칸 때문에 전부 잃습니다.
   */
  'facts_checked_at',
  /* 같은 이유로 09_links.sql이 먼저 돌아 있어야 합니다. */
  'links',
].join(',');

/*
 * 지도에 한 번에 그릴 수 있는 양을 넘기지 않습니다. 이 수를 넘어가면
 * 목록을 통째로 받는 방식 자체를 바꿔야 하는데(화면에 보이는 범위만
 * 받는 식), 그때가 오면 여기가 아니라 설계를 다시 볼 때입니다.
 */
const LIMIT = 500;

export class PlacesUnavailable extends Error {}

export async function fetchApprovedPlaces(config: SupabaseConfig): Promise<Place[]> {
  const query = `select=${COLUMNS}&status=eq.approved&order=created_at.desc&limit=${LIMIT}`;

  let response: Response;
  try {
    response = await fetch(`${config.url}/rest/v1/places?${query}`, {
      headers: {
        apikey: config.publishableKey,
        authorization: `Bearer ${config.publishableKey}`,
      },
    });
  } catch {
    throw new PlacesUnavailable('연결이 끊겼어요.');
  }

  if (!response.ok) throw new PlacesUnavailable(`장소를 불러오지 못했어요. (${response.status})`);

  // 모양이 어긋난 행은 toPlaceRecords가 버립니다. 좌표 없는 장소는 지도에
  // 찍을 수 없어서, 통과시키면 화면이 아니라 데이터가 고장 납니다.
  return toPlaceRecords(await response.json());
}

/**
 * 설정이 없으면 부르지 않습니다.
 *
 * 키 없이 요청하면 401이 돌아오고, 화면에는 "불러오지 못했어요"만 뜹니다.
 * 그 문구로는 서버가 죽은 건지 환경변수를 빠뜨린 건지 알 수 없습니다.
 *
 * 설정은 부를 때 읽습니다. 만들 때 한 번 읽고 붙잡아 두면, 이 함수를 모듈
 * 스코프에서 만드는 App에서는 그 시점이 곧 파일을 불러오는 시점이 됩니다.
 * 그러면 테스트가 환경변수를 갈아끼울 수 있는 자리가 없어집니다.
 */
export function createPlacesFetcher(env: SupabaseEnv) {
  return () => {
    const config = readSupabaseConfig(env);
    return config
      ? fetchApprovedPlaces(config)
      : Promise.reject(new PlacesUnavailable('설정이 빠져 있어요. 환경변수를 확인해주세요.'));
  };
}
