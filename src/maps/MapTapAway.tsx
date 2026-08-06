import { useEffect, useRef } from 'react';
import { useMap } from './MapContext';

export interface MapTapAwayProps {
  /** 지도를 눌렀을 때 할 일. null이면 아무것도 듣지 않습니다. */
  onTap: (() => void) | null;
}

/**
 * 지도를 누르면 열려 있던 것을 닫습니다.
 *
 * 시트는 지도 위를 덮되 모달이 아닙니다. 뒤가 계속 보이니까 사람은 그
 * 뒤를 눌러 치우려고 합니다 -- 지도 앱에서 장소 카드를 닫는 가장 흔한
 * 손짓이 그것입니다. 닫는 길이 X 버튼 하나뿐이면, 뒤를 눌러본 사람에게는
 * 화면이 반응하지 않는 것으로 남습니다.
 *
 * ---- 핀을 누른 것과 구분됩니다 ----
 *
 * 구글 지도는 마커를 누른 것과 지도 바탕을 누른 것을 따로 알려줍니다.
 * 그래서 다른 핀을 누르면 그 장소로 바뀌고, 빈 곳을 누르면 닫힙니다.
 * 우리가 좌표로 판정할 일이 아닙니다.
 *
 * 지도를 끄는 것(pan)은 click을 만들지 않습니다. 지도를 옮겨 보다가
 * 시트가 닫히는 일은 생기지 않습니다.
 */
export function MapTapAway({ onTap }: MapTapAwayProps) {
  const map = useMap();

  /*
   * 부모가 렌더마다 새 함수를 넘겨도 리스너를 떼었다 붙였다 하지 않습니다.
   * 그 사이에 들어온 탭이 사라질 수 있습니다.
   */
  const handler = useRef(onTap);
  useEffect(() => {
    handler.current = onTap;
  }, [onTap]);

  useEffect(() => {
    const listener = map.addListener('click', () => handler.current?.());
    return () => listener.remove();
  }, [map]);

  return null;
}
