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

export async function sharePlace(
  name: string,
  url: string,
  target: ShareTarget = navigator,
): Promise<ShareOutcome> {
  if (target.share) {
    try {
      /*
       * 이름을 함께 싣습니다.
       *
       * 메신저 미리보기 카드가 아직 없어서(`docs/BACKLOG.md` I-1) 받는 사람은
       * 공용 카드와 uuid 주소만 봅니다. 「여기 가봐」의 「여기」가 링크 안에
       * 숨어버리는데, 이름이 글자로 따라가면 그 한 줄이 스스로를 설명합니다.
       *
       * title과 text에 같은 값을 넣습니다. 받는 앱마다 읽는 칸이 달라서,
       * 하나만 채우면 그 칸을 안 읽는 앱에서 이름이 통째로 사라집니다.
       */
      await target.share({ title: name, text: name, url });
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
    /*
     * 주소만 복사하지 않습니다. 데스크톱에서 붙여넣었을 때 한 줄이 무엇을
     * 가리키는지 스스로 말해야 합니다.
     */
    await target.clipboard?.writeText(`${name}\n${url}`);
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
