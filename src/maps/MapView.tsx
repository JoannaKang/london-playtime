import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Coordinates } from '../shared/place';
import { SERVICE_CENTER } from '../shared/serviceArea';
import type { GoogleMapsLoader } from './googleMapsLoader';
import { MapContext } from './MapContext';
import { useGoogleMapsScript } from './useGoogleMapsScript';
import './MapView.css';

/**
 * 처음 열면 센트럴 런던입니다. 장소 대부분이 여기 있고, 지도를 열자마자
 * 남동부 전체가 보이면 핀 몇 개가 점처럼 흩어져 보일 뿐입니다.
 */
export const LONDON_CENTER: Coordinates = SERVICE_CENTER;
/** Zone 1~2가 한 화면에 들어옵니다. */
export const DEFAULT_ZOOM = 12;

/**
 * 줌아웃 한계.
 *
 * 줌아웃하면 근교 핀까지 보여야 하지만, 거기서 더 나가면 볼 것이 없습니다.
 * 제한이 없으면 손가락 한 번에 세계 지도로 튀어나가 핀이 점도 안 되고,
 * 다시 런던을 찾아 들어와야 합니다.
 *
 * 8이면 폰 화면에 대략 150km, 태블릿에서는 그 이상이 들어옵니다.
 * 반경 100km 안의 장소를 훑기에 충분하고 그 밖으로는 나가지 않습니다.
 */
export const MIN_ZOOM = 8;

/**
 * 구글이 얹어주는 장소 아이콘을 지웁니다.
 *
 * 아이콘이 색과 모양을 다 갖추고 있어서 정작 우리가 추천한 핀보다 눈에 띕니다.
 * 사용자가 "이 앱이 고른 곳"과 "구글이 그냥 표시한 곳"을 구분하지 못하면
 * 추천 지도라는 목적 자체가 흐려집니다.
 *
 * 지명 텍스트는 남깁니다. 어디쯤인지 가늠하는 데 필요합니다.
 * 지하철역(transit)도 그대로 둡니다. 아이 데리고 갈 곳을 고를 때
 * 역에서 가까운지가 실제 판단 기준이 됩니다.
 */
const MAP_STYLES: google.maps.MapTypeStyle[] = [
  { featureType: 'poi', elementType: 'labels.icon', stylers: [{ visibility: 'off' }] },
  /*
   * 지도의 채도를 낮춥니다.
   *
   * 우리가 얹는 핀과 칩은 지도와 같은 채도대에서 서로 경쟁하고 있었습니다.
   * 정보를 얹는 앱에서는 바탕이 되는 지도를 물리고 얹은 것을 띄우는 쪽이
   * 맞습니다. 지도를 살리려고 UI 채도를 죽이면 둘 다 탁해집니다.
   */
  { elementType: 'geometry', stylers: [{ saturation: -35 }, { lightness: 8 }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ saturation: -25 }] },
];

export interface MapViewProps {
  loadScript: GoogleMapsLoader;
  center?: Coordinates;
  zoom?: number;
  /** 지도가 준비된 뒤에만 그려집니다. 핀이나 오버레이를 넣으세요. */
  children?: ReactNode;
  /**
   * 보여줄 것이 준비됐을 때 부릅니다. 첫 화면 가림막이 이걸 보고 걷힙니다.
   *
   * **「성공했다」가 아니라 「덮어둘 이유가 없어졌다」입니다.** 오류 화면도
   * 보여줘야 하는 화면이라 그때도 부릅니다. 성공만 알리면 지도가 실패한
   * 사람은 가림막만 보다 8초를 채웁니다.
   *
   * 한 번만 오지 않습니다 -- 타일은 밀고 당길 때마다 다시 그려집니다.
   * 받는 쪽이 여러 번 와도 되게 만들어야 합니다.
   *
   * 넘기지 않아도 됩니다. 등록 폼과 정정 폼의 지도는 안 넘깁니다 --
   * 그 화면들은 가림막이 걷힌 뒤에야 열립니다.
   */
  onSettled?: () => void;
}

export function MapView({
  loadScript,
  center = LONDON_CENTER,
  zoom = DEFAULT_ZOOM,
  children,
  onSettled,
}: MapViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<google.maps.Map | null>(null);
  const { status, message, detail, retry } = useGoogleMapsScript(loadScript);
  const { lat, lng } = center;

  useEffect(() => {
    const container = containerRef.current;
    // 지도는 한 번만 만듭니다. 이후 위치 변경은 지도를 다시 만드는 대신
    // panTo로 옮겨야 사용자가 보던 화면이 끊기지 않습니다.
    if (status !== 'ready' || !container || map) return;

    setMap(
      new google.maps.Map(container, {
        center: { lat, lng },
        zoom,
        minZoom: MIN_ZOOM,
        // 기본 컨트롤은 화면을 잡아먹으면서 한 손 조작에 도움이 되지 않습니다.
        // 필요한 조작은 우리가 엄지 닿는 위치에 따로 놓습니다.
        disableDefaultUI: true,
        // 구글이 얹어주는 장소 아이콘을 누르면 우리 정보 대신 구글 정보창이 뜹니다.
        clickableIcons: false,
        /*
         * 한 손가락으로 지도를 밀 수 있게 합니다.
         *
         * 기본값(auto)은 지도가 스크롤되는 상자 안에 있으면 두 손가락을
         * 요구합니다. 등록 폼의 지도가 정확히 그 경우인데, 거기서는 한 손가락
         * 드래그가 폼을 스크롤해버리고 "두 손가락으로 지도 이동" 오버레이가
         * 뜹니다. 유모차를 한 손으로 잡은 사람에게 두 손가락은 막힌 길이고,
         * 화면이 "지도를 움직여 맞춰주세요"라고 해놓고 안 움직이는 셈이 됩니다.
         *
         * 지도 바깥에 스크롤할 것이 없는 첫 화면에서도 greedy가 맞습니다.
         */
        gestureHandling: 'greedy',
        styles: MAP_STYLES,
      }),
    );
    // center를 객체째로 의존성에 넣으면 렌더마다 지도를 다시 만듭니다.
  }, [status, map, lat, lng, zoom]);

  /*
   * 타일이 그려진 뒤라야 「지도가 보인다」입니다.
   *
   * 지도 객체가 만들어진 시점과 다릅니다. new google.maps.Map()은 바로
   * 돌아오고 타일은 그 뒤에 채워집니다. 객체 생성 시점에 걷으면 회색판이
   * 그대로 드러나는데, 그건 지금 화면이 겪고 있는 그 문제입니다.
   */
  useEffect(() => {
    if (!map || !onSettled) return;

    const handle = map.addListener('tilesloaded', onSettled);
    return () => handle.remove();
  }, [map, onSettled]);

  // 오류 화면도 보여줘야 하는 화면입니다.
  useEffect(() => {
    if (status === 'error') onSettled?.();
  }, [status, onSettled]);

  if (status === 'error') {
    return (
      <div className="map-view map-view--message" role="alert">
        <p>{message}</p>
        {detail && <p className="map-view__detail">{detail}</p>}
        <button type="button" onClick={retry}>
          다시 시도
        </button>
      </div>
    );
  }

  return (
    <div className="map-view">
      <div ref={containerRef} className="map-view__canvas" role="region" aria-label="장소 지도" />
      {map && <MapContext.Provider value={map}>{children}</MapContext.Provider>}
      {status === 'loading' && (
        <p className="map-view__loading" aria-live="polite">
          지도를 불러오는 중
        </p>
      )}
    </div>
  );
}
