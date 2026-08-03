import { useEffect, useRef } from 'react';
import { useMap } from '../maps/MapContext';
import type { Coordinates } from '../shared/place';
import './PinPicker.css';

/**
 * 지도에서 위치를 고릅니다.
 *
 * 마커를 끌게 하지 않습니다. 손가락이 마커를 덮어서 어디에 놓이는지 안 보이고,
 * 유모차를 한 손으로 잡은 채 정밀하게 끄는 것은 실패합니다.
 * 대신 핀을 화면 한가운데 고정하고 지도를 밀게 합니다. 손가락은 핀에서
 * 떨어진 곳에 있으므로 핀이 어디를 가리키는지 계속 보입니다.
 *
 * 좌표는 지도가 멈춘 뒤(idle)에 읽습니다. 미는 동안 매 프레임 읽으면
 * 상위가 초당 수십 번 다시 그려집니다.
 *
 * 사용자가 지도를 건드리기 전에는 아무 좌표도 올리지 않습니다. 지도를 띄우면
 * idle이 한 번 저절로 발생하는데, 그때 올려버리면 아무도 고르지 않은
 * 런던 중심 좌표가 "고른 위치"가 되어 그대로 제출됩니다.
 */

/** 가게 입구와 옆 가게가 구분되는 배율입니다. */
const CLOSE_ZOOM = 17;

export interface PinPickerProps {
  /** 여기로 지도를 옮깁니다. 현재 위치를 찾았을 때 씁니다. */
  center: Coordinates | null;
  /** 지도가 멈출 때마다 한가운데 좌표를 올립니다. */
  onChange: (location: Coordinates) => void;
}

export function PinPicker({ center, onChange }: PinPickerProps) {
  const map = useMap();
  // 부모가 렌더마다 새 함수를 넘겨도 리스너를 다시 달지 않습니다.
  const report = useRef(onChange);
  report.current = onChange;
  const touched = useRef(false);

  const lat = center?.lat ?? null;
  const lng = center?.lng ?? null;

  useEffect(() => {
    const markTouched = () => {
      touched.current = true;
    };

    const listeners = [
      map.addListener('dragstart', markTouched),
      map.addListener('zoom_changed', markTouched),
      map.addListener('idle', () => {
        if (!touched.current) return;

        const middle = map.getCenter();
        if (!middle) return;
        report.current({ lat: middle.lat(), lng: middle.lng() });
      }),
    ];

    return () => listeners.forEach((listener) => listener.remove());
  }, [map]);

  useEffect(() => {
    if (lat === null || lng === null) return;

    // 우리가 방금 올려보낸 좌표가 되돌아온 것입니다. 지도는 이미 그 자리에
    // 있으므로 건드리지 않습니다. 여기서 움직이면 사용자가 맞춰둔 배율이
    // 드래그할 때마다 되돌아갑니다.
    const middle = map.getCenter();
    if (middle && Math.abs(middle.lat() - lat) < 1e-9 && Math.abs(middle.lng() - lng) < 1e-9) {
      return;
    }

    // 바깥에서 옮긴 것입니다. 현재 위치를 잡았거나 이름으로 찾은 경우인데,
    // 이때는 확대해야 가게 입구를 맞출 수 있습니다. 처음부터 이 배율로
    // 시작하면 반대로 어디가 어딘지 몰라 헤맵니다.
    touched.current = false;
    map.panTo({ lat, lng });
    map.setZoom(CLOSE_ZOOM);
  }, [map, lat, lng]);

  /*
   * 아직 아무 데도 정하지 않았으면 핀을 흐리게 그립니다.
   *
   * 진하게 그리면 사용자 눈에는 핀이 이미 놓여 있습니다. 그 상태로 다음을
   * 누르면 "위치를 먼저 정해주세요"가 뜨는데, 화면이 보여주는 것과 말이
   * 정면으로 어긋납니다. 지도를 1px만 밀면 해결된다는 걸 알 방법이 없습니다.
   */
  const placed = center !== null;

  return (
    <div className={`pin-picker${placed ? '' : ' pin-picker--waiting'}`} aria-hidden="true">
      <svg className="pin-picker__pin" viewBox="0 0 44 52" width="44" height="52">
        <ellipse className="pin-picker__contact" cx="22" cy="48" rx="7" ry="2.5" />
        <path
          className="pin-picker__body"
          d="M22 47 L14 33 A13 13 0 1 1 30 33 Z"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <circle className="pin-picker__eye" cx="22" cy="22" r="4" />
      </svg>
    </div>
  );
}
