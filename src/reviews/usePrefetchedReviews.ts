import { useCallback, useEffect, useRef } from 'react';
import type { PlaceReview } from '../shared/review';

/**
 * 시트를 여는 순간 후기를 받기 시작합니다.
 *
 * 지금까지는 「방문 후기」를 누른 뒤에야 요청이 나갔습니다. 화면 녹화를
 * 프레임으로 재보니 그 왕복이 네 프레임(약 67ms)이고, 그동안 패널이 비어
 * 있습니다. 높이는 자리를 잡아둬서 안 움직이는데도 흰 면이 잠깐 보이는
 * 것이 탭을 넘길 때의 깜빡임이었습니다.
 *
 * 기다리는 시간을 줄이는 대신 **기다리는 자리를 옮깁니다.** 사람은 시트를
 * 열고 추천 이유와 시설 정보를 먼저 읽습니다. 그 몇 초 사이에 후기가 와
 * 있으면, 탭을 누르는 순간에는 이미 손에 있습니다.
 *
 * ---- 값을 치릅니다 ----
 *
 * 후기 탭을 안 여는 사람의 몫까지 요청이 나갑니다. 핀 하나를 누를 때마다
 * 요청이 하나 더 생기는 셈입니다. 그 대신 얻는 것이 "누르면 이미 거기
 * 있다"이고, 이 화면에서는 그쪽이 맞다고 봤습니다 -- 후기는 곁다리가
 * 아니라 이 지도가 구글맵과 다른 이유의 절반입니다.
 */
export function usePrefetchedReviews(
  placeId: string,
  load?: (placeId: string) => Promise<PlaceReview[]>,
): () => Promise<PlaceReview[]> {
  /*
   * 부르는 쪽이 렌더마다 새 함수를 넘겨도 다시 받지 않도록 ref에 둡니다.
   * 이걸 의존성에 그대로 넣으면 렌더마다 효과가 다시 돌아 요청이 끝없이
   * 나갑니다.
   */
  const loadRef = useRef(load);
  useEffect(() => {
    loadRef.current = load;
  }, [load]);

  const cache = useRef<{ id: string; promise: Promise<PlaceReview[]> } | null>(null);

  const fetchReviews = useCallback(() => {
    const current = loadRef.current;
    // 후기를 이을 길이 없는 화면(미리보기, 스크린샷 도구)도 성립해야 합니다.
    if (!current) return Promise.resolve([]);

    const cached = cache.current;
    if (cached?.id === placeId) return cached.promise;

    const promise = current(placeId);
    /*
     * 실패한 약속을 들고 있으면 「다시 시도」가 같은 실패를 그대로
     * 돌려줍니다. 눌러도 아무 일이 안 나는 버튼이 되므로 실패는 잊습니다.
     */
    promise.catch(() => {
      if (cache.current?.promise === promise) cache.current = null;
    });
    cache.current = { id: placeId, promise };
    return promise;
  }, [placeId]);

  useEffect(() => {
    /*
     * 결과를 여기서 쓰지 않습니다. 받아두는 것이 전부이고, 읽는 것은
     * 후기 패널이 마운트될 때 같은 약속을 다시 받아 갑니다.
     */
    void fetchReviews().catch(() => {});
  }, [fetchReviews]);

  return fetchReviews;
}
