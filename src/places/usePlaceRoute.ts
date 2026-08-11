import { useCallback, useEffect, useState } from 'react';
import { placeCodeFromPath, placePath } from '../shared/placeUrl';

/**
 * 열려 있는 시트를 주소에 비칩니다.
 *
 * **고른 장소가 진실이고 주소는 그 그림자입니다.** 주소를 보고 상태를 정하는
 * 것은 처음 들어올 때와 뒤로가기 두 번뿐이고, 그 밖에는 상태가 주소를 씁니다.
 * 반대로 두면 시트를 닫고 지도를 보다 새로고침했을 때 닫았던 시트가 다시 열립니다.
 *
 * 뒤로가기는 **시트를 닫습니다.** 이전에 보던 시트로 되돌아가지 않습니다 --
 * MapFocus가 지도를 끌고 다녀 화면이 크게 움직이고, 필터가 주소에 없어서
 * 되돌아간 장소가 걸러져 있을 수 있고, 아이폰에서 뒤로가기는 왼쪽 가장자리
 * 스와이프인데 시트가 이미 그 손짓으로 탭을 넘기고 있습니다.
 */

/**
 * 우리가 시트를 열면서 만든 기록인지.
 *
 * 이걸 ref가 아니라 history.state에 담는 것이 핵심입니다. 표시가 기록과 함께
 * 움직이므로 앞으로가기로 되돌아온 항목에도 그대로 붙어 있습니다.
 * ref로 들고 있으면 뒤로 갔다 앞으로 온 순간 어긋납니다.
 */
interface SheetEntry {
  placeSheet?: true;
}

export interface PlaceRoute {
  /**
   * 지금 열려 있어야 할 장소의 **코드**. 없으면 null.
   *
   * id가 아닙니다. 주소에는 uuid의 앞 마디만 실리므로, 이 값으로 목록을
   * 찾을 때는 matchesPlaceCode를 지나야 합니다.
   */
  placeCode: string | null;
  /** 핀을 눌렀을 때. */
  open: (id: string) => void;
  /** 닫기 버튼·지도 탭·아래로 끌기·Escape가 모두 여기로 옵니다. */
  close: () => void;
}

export function usePlaceRoute(): PlaceRoute {
  const [placeCode, setPlaceCode] = useState(() => placeCodeFromPath(window.location.pathname));

  useEffect(() => {
    /*
     * 여기서는 주소를 읽기만 합니다. 기록을 건드리면 사용자가 누른
     * 뒤로가기에 우리가 한 번 더 뒤로가기를 얹는 꼴이 됩니다.
     */
    const onPop = () => setPlaceCode(placeCodeFromPath(window.location.pathname));
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const open = useCallback((id: string) => {
    const path = placePath(id);

    if (placeCodeFromPath(window.location.pathname)) {
      /*
       * 시트가 열린 채로 다른 핀으로 옮기는 중입니다. 기록을 쌓지 않습니다 --
       * 쌓으면 여러 곳을 구경한 사람이 나가려고 뒤로가기를 여덟 번 눌러야
       * 합니다. 갈아끼우면 뒤로가기 한 번이 언제나 「시트 닫기」 하나입니다.
       *
       * 표시는 그대로 물려줍니다. 이 자리에 어떻게 왔는지는 안 바뀌었습니다.
       */
      window.history.replaceState(window.history.state, '', path);
    } else {
      window.history.pushState({ placeSheet: true } satisfies SheetEntry, '', path);
    }

    setPlaceCode(placeCodeFromPath(path));
  }, []);

  const close = useCallback(() => {
    const entry = window.history.state as SheetEntry | null;

    if (entry?.placeSheet) {
      /*
       * 우리가 쌓은 기록입니다. back으로 걷어내야 짝이 맞습니다.
       * 주소만 바꾸면 기록이 남아서, 나중에 뒤로가기를 누를 때 방금 닫은
       * 시트가 되살아납니다.
       */
      window.history.back();
    } else {
      /*
       * 링크를 받고 바로 들어온 경우입니다. `/place/<id>`가 이 사람이 도착한
       * 첫 자리라, 여기서 back을 부르면 카톡 대화방으로 나갑니다. 시트를
       * 한 번 닫았을 뿐인데 앱을 잃고, 그 사람이 바로 우리가 붙잡아야 하는
       * 신규 사용자입니다.
       */
      window.history.replaceState(null, '', '/');
    }

    // back은 곧 popstate를 부르고 그쪽도 같은 값을 넣습니다. 여기서 먼저
    // 넣는 것은 손가락이 답을 기다리지 않게 하려는 것입니다.
    setPlaceCode(null);
  }, []);

  return { placeCode, open, close };
}
