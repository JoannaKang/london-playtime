import { useEffect, useMemo, useRef, type ReactNode } from 'react';
import { useGeolocation } from '../maps/useGeolocation';
import type { Coordinates, Place } from '../shared/place';
import type { DraftField } from '../shared/validateDraft';
import { nearbyPlaces } from './nearbyPlaces';
import './LocationStep.css';

/**
 * 어디인지 정하는 단계.
 *
 * 이 단계의 목적은 하나입니다. 좌표를 얻는 것. 좌표 없는 장소는 지도에 찍을 수
 * 없어서 이 서비스에 존재할 수 없습니다.
 *
 * 주소는 좌표를 만들지 않습니다. 주소를 좌표로 바꾸려면 지오코딩을 불러야 하고,
 * 무엇보다 주소를 잘못 적었을 때 엉뚱한 좌표가 조용히 들어가는 것이 가장 나쁜
 * 결과입니다. 좌표는 항상 사람이 눈으로 본 지도에서만 나옵니다. 주소 칸은
 * 표시와 딥링크, 그리고 승인할 때 눈으로 대조하는 용도입니다.
 *
 * 지도는 children으로 받습니다. 지도를 직접 들고 있으면 이 단계를 테스트할
 * 때마다 지도 SDK를 흉내내야 하고, 그러면 정작 확인하고 싶은 흐름이 묻힙니다.
 */

/** validateDraft와 맞춰 둡니다. 폼이 통과시킨 값을 서버가 거절하면 안 됩니다. */
const MAX_ADDRESS = 200;

export interface LocationStepProps {
  /** 아직 정하지 않았으면 null입니다. */
  location: Coordinates | null;
  address: string;
  onLocation: (location: Coordinates) => void;
  onAddress: (address: string) => void;
  /** 지도 자리. 없으면 지도를 못 불러온 상황으로 보고 안내합니다. */
  children?: ReactNode;
  errors?: Partial<Record<DraftField, string>>;
  /** 이미 지도에 있는 승인된 장소. 중복 제출을 그 자리에서 막기 위해 봅니다. */
  places?: Place[];
  /** 근처 장소를 눌렀을 때. 없으면 안내만 하고 넘어갈 곳을 주지 않습니다. */
  onPick?: (place: Place) => void;
}

export function LocationStep({
  location,
  address,
  onLocation,
  onAddress,
  children,
  errors = {},
  places = [],
  onPick,
}: LocationStepProps) {
  const { status, position, message, locate } = useGeolocation();
  // 부모가 새 함수를 넘겨줄 때마다 위치를 다시 밀어넣지 않도록 붙잡아 둡니다.
  const report = useRef(onLocation);
  report.current = onLocation;

  // 지도를 미는 동안 좌표가 계속 바뀝니다. 그때마다 전체 목록을 훑지 않습니다.
  const nearby = useMemo(() => nearbyPlaces(places, location), [places, location]);

  useEffect(() => {
    if (!position) return;
    // 찾은 위치로 지도를 옮겨두기만 합니다. 여기서 확정하지 않는 이유는
    // 런던 도심 GPS가 건물 때문에 수십 미터씩 틀어지기 때문입니다. 그대로
    // 저장하면 옆 블록에 핀이 찍히고, 그걸 보고 찾아간 사람은 헤맵니다.
    // 확정은 사용자가 화면에서 핀을 맞춘 뒤입니다.
    report.current(position);
  }, [position]);

  return (
    <section className="location-step">
      {/*
        마지막 단계입니다. 여기 오기 전에 이름과 추천 이유를 이미 적었으므로,
        묻는 것이 아니라 확인하는 자리입니다. "어디예요?"는 아무 단서 없이
        답을 요구하는 말이었습니다.
      */}
      <h2 className="location-step__title">여기가 맞나요?</h2>

      <div className="location-step__map">
        {children ?? (
          <p className="location-step__fallback">
            지도를 불러오지 못했어요. 주소만 적어서 보내주시면 저희가 위치를 찾아 올릴게요.
          </p>
        )}
      </div>

      <p className="location-step__guide" aria-live="polite">
        {location
          ? '핀이 가게 입구에 있나요? 지도를 움직여 맞춰주세요.'
          : '지도를 움직여 핀을 그 자리에 맞춰주세요. 지금 그곳에 계시면 아래 버튼이 빠릅니다.'}
      </p>

      <button
        type="button"
        className="location-step__locate"
        onClick={locate}
        disabled={status === 'locating'}
      >
        {status === 'locating' ? '위치를 찾는 중…' : '현재 위치로 놓기'}
      </button>

      {message && (
        <p className="location-step__error" role="status">
          {message}
        </p>
      )}
      {errors.location && <p className="location-step__error">{errors.location}</p>}

      {nearby.length > 0 && (
        <div className="location-step__nearby">
          <p className="location-step__nearby-title">이 근처에 이미 있어요</p>
          <ul className="location-step__nearby-list">
            {nearby.map(({ place }) => (
              <li key={place.id}>
                <button
                  type="button"
                  className="location-step__nearby-item"
                  onClick={() => onPick?.(place)}
                  // 볼 곳이 없으면 누를 수 있는 것처럼 보이면 안 됩니다.
                  disabled={!onPick}
                >
                  {place.name}
                </button>
              </li>
            ))}
          </ul>
          <p className="location-step__nearby-hint">
            같은 곳이면 그만 두셔도 돼요. 다른 곳이면 그대로 이어가세요.
          </p>
        </div>
      )}

      <div className="location-step__field">
        <label className="location-step__label" htmlFor="place-address">
          주소 또는 우편번호
        </label>
        <p className="location-step__hint" id="place-address-hint">
          우편번호만 적어도 돼요.
        </p>
        <input
          id="place-address"
          className="location-step__input"
          type="text"
          value={address}
          maxLength={MAX_ADDRESS}
          placeholder="E8 4QJ"
          onChange={(event) => onAddress(event.target.value)}
          aria-describedby={
            errors.address ? 'place-address-hint place-address-error' : 'place-address-hint'
          }
          aria-invalid={errors.address ? true : undefined}
        />
        {errors.address && (
          <p className="location-step__error" id="place-address-error">
            {errors.address}
          </p>
        )}
      </div>
    </section>
  );
}
