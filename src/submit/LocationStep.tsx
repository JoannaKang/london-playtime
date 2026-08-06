import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useGeolocation } from '../maps/useGeolocation';
import { debugEnabled } from '../shared/debugMode';
import type { Coordinates, Place } from '../shared/place';
import type { DraftField } from '../shared/validateDraft';
import { nearbyPlaces } from './nearbyPlaces';
import type { PlaceFinder } from './findPlaceByName';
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
  /** 앞 단계에서 적은 이름. 이 이름으로 지도에서 찾아줍니다. */
  placeName?: string;
  /** 없으면 이름으로 찾기 버튼을 그리지 않습니다. */
  findPlace?: PlaceFinder;
  /**
   * 고른 카테고리가 "정확한 자리"를 뭐라고 보는지. Category.pinHint입니다.
   *
   * 아직 카테고리를 안 골랐거나 정의에 문구가 없으면 일반적인 말로
   * 내려앉습니다. 카테고리는 운영 중에 늘어나므로 문구가 없는 분류가
   * 반드시 생깁니다.
   */
  pinHint?: string;
}

export function LocationStep({
  location,
  address,
  onLocation,
  onAddress,
  children,
  errors = {},
  places = [],
  placeName = '',
  findPlace,
  pinHint,
}: LocationStepProps) {
  const { status, position, message, locate } = useGeolocation();
  const [finding, setFinding] = useState(false);
  const [findError, setFindError] = useState<{ message: string; detail?: string } | null>(null);
  /*
   * 구글이 무엇을 찾았는지.
   *
   * 이름 검색은 확인 신호가 저절로 생깁니다 -- 내가 친 것과 다른 이름이
   * 돌아오면 틀린 줄 압니다. 그런데 주소 검색은 "SW11 5TN"을 치면
   * "SW11 5TN"이 돌아옵니다. 당연히 일치하니 아무것도 확인해주지 않습니다.
   *
   * 그래서 건물 이름을 보여줍니다. 그게 두 번째 신호입니다. 이 줄이 없으면
   * 엉뚱한 좌표가 조용히 들어가는데, 그게 원래 주소 검색을 만들지 않은
   * 이유였습니다.
   */
  const [foundAt, setFoundAt] = useState<{ name: string; address: string } | null>(null);
  // 부모가 새 함수를 넘겨줄 때마다 위치를 다시 밀어넣지 않도록 붙잡아 둡니다.
  const report = useRef(onLocation);
  report.current = onLocation;

  // 지도를 미는 동안 좌표가 계속 바뀝니다. 그때마다 전체 목록을 훑지 않습니다.
  const nearby = useMemo(() => nearbyPlaces(places, location), [places, location]);

  /*
   * 두 칸 중 하나라도 바뀌면 지난 결과를 지웁니다.
   *
   * 남겨두면 오래된 결과가 다음 검색을 확인해주는 것처럼 보입니다. 확인하라고
   * 둔 줄이 확인을 방해하면 없느니만 못합니다.
   */
  useEffect(() => {
    setFoundAt(null);
  }, [placeName, address]);

  /*
   * 이름과 주소를 합쳐서 던집니다.
   *
   * 둘을 나눠 버튼 두 개로 만들지 않는 이유는, 사용자가 "구글이 이 이름을
   * 알까?"를 눌러보기 전에 판단할 수 없기 때문입니다. 베이비 클래스는
   * 대개 구글 지도에 자기 이름으로 등록돼 있지 않은데, 그걸 아는 방법이
   * 눌러보는 것뿐입니다.
   *
   * 합친 질의가 각각보다 낫습니다. 구글이 모르는 브랜드는 무시하고 건물과
   * 우편번호로 내려앉는데, 그게 우리가 원하는 동작입니다. 상호명이 섞인
   * 모호한 질의가 Text Search의 본래 용도이기도 합니다.
   */
  const query = `${placeName} ${address}`.trim();

  const search = async () => {
    if (!findPlace || finding || query === '') return;

    setFinding(true);
    setFindError(null);
    setFoundAt(null);
    const result = await findPlace(query);
    setFinding(false);

    if (!result.ok) return setFindError({ message: result.message, detail: result.detail });

    setFoundAt({ name: result.place.name, address: result.place.address });

    // 찾아준 자리를 그대로 확정하지 않습니다. 구글이 아는 좌표가 가게 정문이
    // 아닐 수 있어서, 지도를 옮겨두고 확인은 사람이 합니다.
    onLocation(result.place.location);
    // 주소는 비어 있을 때만 채웁니다. 손으로 적어둔 것을 덮으면 안 됩니다.
    if (result.place.address && !address.trim()) onAddress(result.place.address);
  };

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

      <div className="location-step__actions">
        {findPlace && (
          <button
            type="button"
            className="location-step__find"
            onClick={search}
            // 둘 다 비었으면 찾을 것이 없습니다. 부르면 그대로 요금이
            // 나가므로 결과가 뻔한 요청은 보내지 않습니다. 반대로 하나만
            // 있으면 부릅니다 -- 우편번호만 아는 사람이 여기 걸립니다.
            disabled={finding || query === ''}
          >
            {finding ? '찾는 중…' : '이 정보로 찾기'}
          </button>
        )}
        <button
          type="button"
          className="location-step__locate"
          onClick={locate}
          disabled={status === 'locating'}
        >
          {status === 'locating' ? '위치를 찾는 중…' : '현재 위치로 놓기'}
        </button>
      </div>

      <div className="location-step__map">
        {children ?? (
          <p className="location-step__fallback">
            지도를 불러오지 못했어요. 주소를 적고 「이 정보로 찾기」를 누르면 위치를 잡아둘게요.
            확인은 못 하니 저희가 한 번 더 볼게요.
          </p>
        )}
      </div>

      {foundAt && (
        <p className="location-step__found" role="status">
          <span className="location-step__found-label">구글에서 찾은 곳</span>
          {foundAt.name ? (
            <span className="location-step__found-name">
              {foundAt.name}
              {foundAt.address && ` · ${foundAt.address}`}
            </span>
          ) : (
            /*
             * 이름 없이 주소만 돌아온 경우입니다. 우편번호로 찾으면 흔합니다.
             * 그때 핀은 건물 입구가 아니라 도로 한 구간에 찍히므로, 맞다고
             * 넘어가면 안 된다는 것을 분명히 말해야 합니다.
             */
            <span className="location-step__found-name">
              {foundAt.address} — 대략의 자리예요. 지도를 밀어 정확한 곳에 맞춰주세요.
            </span>
          )}
        </p>
      )}

      {findError && (
        <p className="location-step__error" role="status">
          {findError.message}
          {findError.detail && debugEnabled() && (
            <span className="location-step__error-detail">{findError.detail}</span>
          )}
        </p>
      )}

      {message && (
        <p className="location-step__error" role="status">
          {message}
        </p>
      )}
      {errors.location && <p className="location-step__error">{errors.location}</p>}

      {/*
        핀 안내는 지도 바로 아래이자 카테고리 칩 바로 위입니다.
        카테고리를 나중에 고르게 되면서 "공원이면 정문 말고 놀이터 자리"를
        핀을 놓은 뒤에야 읽게 됐습니다. 안내를 칩 곁에 두면 칩을 누르는
        순간 이 문구가 화면 안에서 바뀝니다.
      */}
      <p className="location-step__guide" aria-live="polite">
        {location
          ? (pinHint ?? '핀이 그 자리에 있나요? 지도를 움직여 맞춰주세요.')
          : '지도를 움직여 핀을 그 자리에 맞춰주세요. 지금 그곳에 계시면 위 버튼이 빠릅니다.'}
      </p>

      {nearby.length > 0 && (
        <div className="location-step__nearby">
          <p className="location-step__nearby-title">이 근처에 이미 있어요</p>
          <ul className="location-step__nearby-list">
            {nearby.map(({ place, distanceKm }) => (
              <li key={place.id} className="location-step__nearby-item">
                {/*
                  버튼이 아닙니다. 누를 곳이 없는데 버튼처럼 그리면, 흰 알약에
                  그림자까지 있어서 이 화면의 규칙상 "고른 답"으로 읽힙니다.
                  눌러도 아무 일이 없으면 앱이 고장 난 것으로 보입니다.
                */}
                <span className="location-step__nearby-name">{place.name}</span>
                {/*
                  거리가 있어야 같은 곳인지 판단합니다. 이름만으로는 자기가
                  앉아 있는 카페와 같은 곳인지 알 수 없습니다.
                */}
                <span className="location-step__nearby-distance">{metres(distanceKm)}</span>
              </li>
            ))}
          </ul>
          <p className="location-step__nearby-hint">
            같은 곳이면 그만 두셔도 돼요. 다른 곳이면 그대로 이어가세요.
          </p>
        </div>
      )}

    </section>
  );
}

/** 걸어서 얼마나 되는지 가늠되게 씁니다. "0.03km"는 거리로 읽히지 않습니다. */
function metres(km: number): string {
  return `${Math.round(km * 1000)}m`;
}
