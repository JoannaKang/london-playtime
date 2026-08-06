import { renderHook, waitFor } from '@testing-library/react';
import type { PlaceReview } from '../shared/review';
import { usePrefetchedReviews } from './usePrefetchedReviews';

const rows = (body: string): PlaceReview[] => [
  {
    id: 'r1',
    placeId: 'p1',
    body,
    photos: [],
    status: 'approved',
    createdAt: '2026-06-18T09:00:00.000Z',
  },
];

describe('usePrefetchedReviews', () => {
  it('시트가 열리는 순간 받기 시작한다', async () => {
    const load = vi.fn(async () => rows('첫 글'));

    renderHook(() => usePrefetchedReviews('p1', load));

    // 후기 탭을 누르기 전입니다. 누른 뒤에 받으면 그 왕복이 빈 화면이 됩니다.
    await waitFor(() => expect(load).toHaveBeenCalledWith('p1'));
  });

  it('탭을 눌러도 다시 받지 않는다', async () => {
    const load = vi.fn(async () => rows('첫 글'));
    const { result } = renderHook(() => usePrefetchedReviews('p1', load));
    await waitFor(() => expect(load).toHaveBeenCalledTimes(1));

    // 패널이 마운트되면서 부르는 자리입니다. 이미 받아둔 것을 그대로 씁니다.
    await expect(result.current()).resolves.toEqual(rows('첫 글'));
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('장소가 바뀌면 그 장소 것을 받는다', async () => {
    const load = vi.fn(async (id: string) => rows(`${id} 글`));
    const { rerender } = renderHook(({ id }) => usePrefetchedReviews(id, load), {
      initialProps: { id: 'p1' },
    });
    await waitFor(() => expect(load).toHaveBeenCalledTimes(1));

    rerender({ id: 'p2' });

    // 안 그러면 다른 핀을 눌러도 앞 장소의 후기가 남습니다.
    await waitFor(() => expect(load).toHaveBeenCalledWith('p2'));
  });

  it('렌더마다 새 함수를 넘겨도 다시 받지 않는다', async () => {
    let calls = 0;
    const { rerender } = renderHook(() =>
      usePrefetchedReviews('p1', async () => {
        calls += 1;
        return rows('첫 글');
      }),
    );
    await waitFor(() => expect(calls).toBe(1));

    rerender();
    rerender();

    /*
     * 부르는 쪽이 인라인 함수를 넘기는 것은 흔합니다. 그걸 의존성에 그대로
     * 넣으면 렌더마다 효과가 다시 돌아 요청이 끝없이 나갑니다.
     */
    expect(calls).toBe(1);
  });

  it('실패하면 다음에 다시 받는다', async () => {
    let attempts = 0;
    const load = vi.fn(async () => {
      attempts += 1;
      if (attempts === 1) throw new Error('연결이 끊겼어요.');
      return rows('첫 글');
    });
    const { result } = renderHook(() => usePrefetchedReviews('p1', load));
    await waitFor(() => expect(attempts).toBe(1));

    /*
     * 실패한 약속을 들고 있으면 「다시 시도」가 같은 실패를 그대로
     * 돌려줍니다. 눌러도 아무 일이 안 나는 버튼이 됩니다.
     */
    await expect(result.current()).resolves.toEqual(rows('첫 글'));
  });

  it('후기를 이을 길이 없으면 빈 목록을 준다', async () => {
    const { result } = renderHook(() => usePrefetchedReviews('p1', undefined));

    // 미리보기와 스크린샷 도구는 후기를 안 잇고도 시트를 그립니다.
    await expect(result.current()).resolves.toEqual([]);
  });
});
