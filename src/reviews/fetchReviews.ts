import { readSupabaseConfig, type SupabaseConfig, type SupabaseEnv } from '../data/supabaseConfig';
import { toReviews } from '../shared/review';
import type { PlaceReview } from '../shared/review';

/**
 * 한 장소의 승인된 후기를 가져옵니다.
 *
 * 장소 목록과 같은 길입니다 — 브라우저가 Supabase로 곧장 가고, 읽기에는
 * 판단할 것이 없으니 서버 함수를 두지 않습니다. 쓰기는 반대로 반드시
 * 서버를 지나야 하고, 공개 키에 쓰기 권한이 없는 것이 그 보장입니다.
 *
 * 장소 전체를 받을 때 후기까지 함께 받지 않습니다. 후기는 핀을 눌러 시트를
 * 연 사람만 봅니다. 지도를 여는 것만으로 모든 장소의 모든 후기를 내려받으면,
 * 아무도 안 읽을 글에 첫 화면이 느려집니다.
 */

const COLUMNS = ['id', 'place_id', 'body', 'photos', 'status', 'created_at'].join(',');

/*
 * 한 장소에 이만큼 쌓이면 목록을 나눠 받는 방식 자체를 다시 볼 때입니다.
 * 여기 숫자를 키우는 것으로는 풀리지 않습니다.
 */
const LIMIT = 50;

export class ReviewsUnavailable extends Error {}

/**
 * 조건 값에 넣어도 안전한 형태로 바꿉니다.
 *
 * encodeURIComponent만으로는 모자랍니다. 그 함수는 괄호와 작은따옴표를
 * 그대로 두는데, PostgREST에서는 둘 다 문법입니다 — 괄호는 조건을 묶고
 * 따옴표는 값을 감쌉니다. 쉼표까지 셋이 조건을 무너뜨릴 수 있습니다.
 */
function filterValue(raw: string): string {
  return encodeURIComponent(raw).replace(
    /[!'()*]/g,
    (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`,
  );
}

export async function fetchApprovedReviews(
  config: SupabaseConfig,
  placeId: string,
): Promise<PlaceReview[]> {
  /*
   * 장소 id를 반드시 인코딩합니다.
   *
   * 이 값은 우리가 만든 것이지만 CSV로 넣은 장소는 사람이 지은 이름을 씁니다.
   * 쉼표나 괄호가 섞이면 PostgREST가 그것을 조건 문법으로 읽습니다. 그러면
   * 엉뚱한 장소의 후기가 오거나, 조건이 통째로 무너져 전부 옵니다.
   */
  const query = [
    `select=${COLUMNS}`,
    `place_id=eq.${filterValue(placeId)}`,
    'status=eq.approved',
    // 최신이 위입니다. 가장 최근에 다녀온 사람의 말이 지금 사실에 가깝습니다.
    'order=created_at.desc',
    `limit=${LIMIT}`,
  ].join('&');

  let response: Response;
  try {
    response = await fetch(`${config.url}/rest/v1/place_reviews?${query}`, {
      headers: {
        apikey: config.publishableKey,
        authorization: `Bearer ${config.publishableKey}`,
      },
    });
  } catch {
    throw new ReviewsUnavailable('연결이 끊겼어요.');
  }

  if (!response.ok) throw new ReviewsUnavailable(`후기를 불러오지 못했어요. (${response.status})`);

  // 모양이 어긋난 행은 toReviews가 버립니다. 한 줄이 깨졌다고 목록 전체를
  // 버리면 후기가 통째로 안 보입니다.
  return toReviews(await response.json());
}

/**
 * 설정은 부를 때 읽습니다.
 *
 * 만들 때 한 번 읽고 붙잡아 두면, 이 함수를 모듈 스코프에서 만드는 쪽에서는
 * 그 시점이 곧 파일을 불러오는 시점이 됩니다. 그러면 테스트가 환경변수를
 * 갈아끼울 자리가 없어집니다. createPlacesFetcher와 같은 이유입니다.
 */
export function createReviewsFetcher(env: SupabaseEnv) {
  return (placeId: string) => {
    const config = readSupabaseConfig(env);
    return config
      ? fetchApprovedReviews(config, placeId)
      : Promise.reject(new ReviewsUnavailable('설정이 빠져 있어요. 환경변수를 확인해주세요.'));
  };
}

export type ReviewsFetcher = ReturnType<typeof createReviewsFetcher>;
