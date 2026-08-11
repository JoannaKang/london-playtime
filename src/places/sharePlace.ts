/**
 * 장소 하나를 남에게 보냅니다.
 *
 * 무슨 일이 일어났는지를 돌려주기만 하고, 화면에 무엇을 띄울지는 정하지
 * 않습니다. 부르는 쪽이 그걸 정해야 **아무 말도 하지 않는 경우**를 여기서
 * 강제하지 않게 됩니다 -- 아래 'cancelled'가 그렇습니다.
 */

export type ShareOutcome =
  /** OS 공유 시트가 떴고 사용자가 끝냈습니다. 아무 말도 하지 마세요 -- 시트가 답입니다. */
  | 'shared'
  /** 공유 시트가 없어서 주소를 복사했습니다. */
  | 'copied'
  /** 사용자가 공유 시트를 스스로 닫았습니다. 아무 말도 하지 마세요. */
  | 'cancelled'
  /** 복사도 못 했습니다. */
  | 'failed';

/** navigator에서 우리가 쓰는 부분만. 테스트에서 통째로 갈아끼웁니다. */
export interface ShareTarget {
  share?: (data: { title?: string; text?: string; url?: string }) => Promise<void>;
  clipboard?: { writeText: (text: string) => Promise<void> };
}

/**
 * 보내는 글 한 덩어리.
 *
 * **주소를 이 안에 넣습니다.** 공유 API의 url 칸을 따로 쓰면 카카오톡이
 * 그 칸을 버립니다 -- 실제로 이름만 덩그러니 간 말풍선을 확인했습니다.
 * 받는 사람 대부분이 카톡으로 받는 서비스라, 여기서는 카톡이 읽는 칸이
 * 곧 유일한 칸입니다.
 *
 * 이모지 둘은 장식이 아닙니다. 단톡방에 링크만 덜렁 던져진 것과 사람이
 * 골라 보낸 것을 가르는 표시입니다 -- 앞의 핀이 「장소 이야기」라고 알리고
 * 뒤의 눈이 「눌러보라」고 합니다. 글자로 같은 말을 하면 그만큼 길어집니다.
 *
 * 지킬 수 있는 것만 말합니다. 「모든 정보」라고 썼다가 물렀습니다 -- 실제로
 * 담긴 것은 그 장소 하나에 대한 추천 이유와 시설 몇 칸과 방문 후기이고,
 * 링크를 눌러 그것보다 큰 것을 기대한 사람은 속았다고 느낍니다.
 *
 * 서비스 이름은 넣지 않습니다. 주소(londonnadeuri.com)와 링크 카드가 이미
 * 말하고, 한 줄 안에 다른 「나들이」가 하나 더 있으면 둘 중 무엇이 서비스
 * 이름인지 헷갈립니다.
 */
export function shareText(name: string, url: string): string {
  return `📍${name}\n아이 데리고 가기 어떤 곳인지 미리 보고 가세요 👀\n${url}`;
}

export async function sharePlace(
  name: string,
  url: string,
  target: ShareTarget = navigator,
): Promise<ShareOutcome> {
  if (target.share) {
    try {
      /*
       * url 칸을 안 씁니다. 위 shareText가 주소까지 들고 있습니다.
       *
       * 둘 다 채우면 두 칸을 다 읽는 앱에서 주소가 두 번 나옵니다. 하나만
       * 골라야 하는데, 카톡이 버리는 쪽이 url 칸이라 글 쪽을 택했습니다.
       * title은 남겨둡니다 -- 안드로이드에서 메일 제목이 되고, iOS 공유
       * 시트의 머리글이 됩니다.
       */
      await target.share({ title: name, text: shareText(name, url) });
      return 'shared';
    } catch (cause) {
      /*
       * 사용자가 그만둔 것을 실패로 알리지 마세요.
       *
       * 공유 시트를 스스로 닫은 사람에게 「복사했어요」는 안 한 일을 했다는
       * 거짓말이고, 「실패했어요」는 자기 행동을 실패로 규정당하는 것입니다.
       */
      if (cause instanceof Error && cause.name === 'AbortError') return 'cancelled';
      // 권한 정책 같은 다른 이유입니다. 복사로 내려가 볼 값은 있습니다.
    }
  }

  try {
    // 복사도 같은 글입니다. 붙여넣은 자리가 어디든 같은 것이 가야 합니다.
    await target.clipboard?.writeText(shareText(name, url));
    if (!target.clipboard) return 'failed';
    return 'copied';
  } catch {
    /*
     * 웹뷰 권한이나 오래된 사파리에서 막힙니다. 여기서 조용히 끝내면
     * 「눌러도 반응 없는 버튼」이 되고, 한 번 그렇게 기억되면 그 화면은
     * 통째로 고장 난 것이 됩니다.
     */
    return 'failed';
  }
}
