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
  /**
   * 주소가 바뀌었을 때. 구글이 찾아 채운 값이면 fromSearch가 참입니다.
   *
   * 출처를 함께 올리는 이유는 확인 화면 때문입니다. 거기서 「구글에서 찾은
   * 주소」와 「직접 적은 주소」는 사람이 대조할 재료가 다릅니다.
   */
  onAddress: (address: string, fromSearch?: boolean) => void;
  /**
   * 지금 주소 칸의 값을 검색이 써넣었는지.
   *
   * 사람이 적은 주소일 때만 「이 주소로 찾기」를 냅니다. 초안이 이 값을
   * 이미 들고 있어서(addressFromSearch) 여기서 다시 짐작하지 않습니다.
   */
  addressFromSearch?: boolean;
  /**
   * 주소를 고친 뒤 핀을 안 맞춘 채로 넘어가려 했는지.
   *
   * 참이면 대조하라는 한 줄을 냅니다. 언제 참인지는 SubmitFlow가 정합니다 --
   * 이 화면은 자기가 막혔다는 사실을 모르기 때문입니다.
   */
  pinMismatch?: boolean;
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
  addressFromSearch,
  pinMismatch,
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
  /** 결과 줄. 도착하면 이 자리로 눈을 옮깁니다. */
  const found = useRef<HTMLParagraphElement>(null);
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
   * 검색이 방금 써넣은 주소.
   *
   * 「검색이 채운 값」과 「사람이 고친 값」을 가르는 유일한 표시입니다.
   * 이걸 못 가르는 것이 이번 사고의 뿌리였습니다 -- 예전에는 구별할 방법이
   * 없다는 이유로 주소를 아예 안 덮었고, 그래서 핀만 옮겨가고 주소는 낡은
   * 채로 남았습니다. 검색이 써넣은 문자열 하나를 기억해 두면 구별됩니다.
   */
  const wroteAddress = useRef<string | null>(null);

  /*
   * 이름이 바뀌면 지난 결과를 지웁니다.
   *
   * 남겨두면 오래된 결과가 다음 검색을 확인해주는 것처럼 보입니다. 확인하라고
   * 둔 줄이 확인을 방해하면 없느니만 못합니다.
   */
  useEffect(() => {
    setFoundAt(null);
  }, [placeName]);

  /*
   * 주소도 마찬가지지만, 검색이 방금 써넣은 값은 예외입니다.
   *
   * 이 예외가 없으면 결과 줄이 뜨자마자 스스로 지워집니다 -- 검색이
   * 주소를 덮는 순간 이 효과가 돌기 때문입니다. 사람이 고친 주소만
   * 지난 결과를 무효로 만듭니다.
   */
  useEffect(() => {
    if (address === wroteAddress.current) return;
    wroteAddress.current = null;
    setFoundAt(null);
  }, [address]);

  /*
   * 이름과 주소를 합쳐서 던집니다.
   *
   * 둘을 나눠 버튼 두 개로 만들지 않는 이유는, 사용자가 "구글이 이 이름을
   * 알까?"를 눌러보기 전에 판단할 수 없기 때문입니다. 베이비 클래스는
   * 대개 구글 지도에 자기 이름으로 등록돼 있지 않은데, 그걸 아는 방법이
   * 눌러보는 것뿐입니다.
   *
   * 이름만 넘깁니다. 주소는 질의에 넣지 않습니다.
   *
   * 전에는 `${placeName} ${address}`였습니다. 그러면 결과가 한 번 나온 뒤의
   * 「다시 찾기」가 구조적으로 같은 답을 돌려줍니다 -- 구글이 준 주소가
   * 그대로 질의에 다시 들어가니까요. 이름을 아무리 고쳐도 질의 안의 낡은
   * 주소가 이깁니다. 첫 결과가 틀리면 그 자리에서 빠져나올 길이 없었습니다.
   *
   * 파일 머리의 "주소는 좌표를 만들지 않는다"는 전제도 그때 반쯤 깨져
   * 있었습니다. 지오코딩이 아니라 Text Search를 거칠 뿐, 사용자가 적은
   * 주소 문자열이 좌표를 정하고 있었습니다.
   *
   * 같은 이름의 지점이 여럿이면 이름 칸에 동네를 함께 적습니다.
   * 사람들이 구글 지도에서 원래 그렇게 칩니다.
   *
   * 이름이 없을 때만 주소로 내려앉습니다. 집에서 릴스를 보고 등록하는
   * 사람은 우편번호만 아는데, 이름으로만 찾게 하면 그 사람이 막힙니다.
   * 둘을 합치지만 않으면 낡은 주소가 새 검색을 오염시키지 않습니다 --
   * 이름이 생기는 순간 질의에서 주소가 빠집니다.
   */
  const query = placeName.trim() || address.trim();

  /*
   * 주소로 찾는 문을 언제 여는가.
   *
   * 이름이 비어 있으면 위 query가 이미 주소를 씁니다. 그때 버튼을 하나 더
   * 내면 같은 일을 하는 버튼이 둘이 됩니다.
   */
  const showAddressSearch =
    !addressFromSearch && address.trim() !== '' && placeName.trim() !== '';

  const search = async (term: string = query) => {
    if (!findPlace || finding || term === '') return;

    setFinding(true);
    setFindError(null);
    setFoundAt(null);
    const result = await findPlace(term);
    setFinding(false);

    if (!result.ok) return setFindError({ message: result.message, detail: result.detail });

    setFoundAt({ name: result.place.name, address: result.place.address });
    /*
     * 결과 줄로 눈을 옮깁니다.
     *
     * 이제 버튼 바로 아래라 대개 이미 보이지만, 자판이 올라와 있거나
     * 아래로 내려가 있던 사람에게는 여전히 화면 밖일 수 있습니다.
     * SubmitFlow.showFirstError가 쓰는 것과 같은 관용구입니다.
     */
    requestAnimationFrame(() => {
      found.current?.scrollIntoView?.({ block: 'center' });
    });

    // 찾아준 자리를 그대로 확정하지 않습니다. 구글이 아는 좌표가 가게 정문이
    // 아닐 수 있어서, 지도를 옮겨두고 확인은 사람이 합니다.
    onLocation(result.place.location);
    /*
     * 찾았으면 주소를 언제나 덮습니다.
     *
     * 전에는 "비어 있을 때만" 채웠습니다. 손으로 적은 것을 지키려던
     * 규칙인데, 「손으로 적은 것」과 「먼저 검색이 채워준 것」을 구별할 수
     * 없어서 둘 다 지켰습니다. 그래서 이름을 고치고 다시 찾으면 핀만
     * 옮겨가고 주소는 낡은 채로 남았고, 그 주소로 길찾기가 열렸습니다.
     *
     * 덮는 쪽이 맞는 이유: 버튼을 누르는 것은 무심코 하는 일이 아니라
     * 의도적 행위입니다. 그리고 잃는 것(타이핑한 몇 글자)과 얻는 것(딥링크가
     * 엉뚱한 동네를 여는 일이 없어지는 것)의 크기가 다릅니다.
     *
     * 조용히 덮지는 않습니다. 바로 위 결과 줄이 무엇을 찾았는지 말합니다.
     */
    if (result.place.address) {
      wroteAddress.current = result.place.address;
      onAddress(result.place.address, true);
    }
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
      {/*
        찾기가 맨 위입니다. 그리고 결과가 바로 그 아래입니다.

        전에는 주소 칸 -> 찾기 -> 지도 -> 결과 순서였습니다. 402px에서
        재보니 결과 줄이 y=817인데 스크롤 영역 바닥이 802라, 누른 직후
        화면이 누르기 전과 픽셀 단위로 같았습니다. 결과를 보려면 400px을
        밀어야 하고 그 사이를 지도가 막고 있어서, 미는 도중에 지도를
        잡으면 핀이 움직였습니다.

        이 줄은 장식이 아니라 이 화면의 유일한 검증 장치입니다. 실제로
        엉뚱한 주소가 그대로 등록돼 길찾기가 다른 지점을 열었고, 그것을
        말해줄 유일한 줄이 화면 밖에 있었습니다.

        버튼이 무엇 바로 위/아래에 있는지가 곧 그 버튼의 목적어이기도
        합니다. 주소 칸 밑에 붙여두면 문구를 뭘로 바꿔도 눈은 주소를
        가리킵니다 -- 근접성이 라벨보다 셉니다.
      */}
      {findPlace && (
        <div className="location-step__search">
          <button
            type="button"
            className="location-step__find"
            // 그냥 넘기면 클릭 이벤트가 질의 자리로 들어갑니다.
            onClick={() => search()}
            // 이름이 없으면 찾을 것이 없습니다. 부르면 그대로 요금이 나가므로
            // 결과가 뻔한 요청은 보내지 않습니다.
            disabled={finding || query === ''}
          >
            {finding ? '찾는 중…' : '장소 이름으로 구글에서 찾기'}
          </button>
        </div>
      )}

      {foundAt && (
        <p className="location-step__found" role="status" ref={found}>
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


      <div className="location-step__field">
        <label className="location-step__label" htmlFor="place-address">
          주소 또는 우편번호
        </label>
        <p className="location-step__hint" id="place-address-hint">
          자동 입력된 주소가 틀렸다면 직접 적어주세요.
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
        {/*
          이름으로 찾은 곳이 틀렸을 때 빠져나오는 문입니다.

          질의는 이름 아니면 주소입니다(위 query). 이름이 차 있으면 주소를
          아무리 고쳐도 같은 질의가 나가고 같은 답이 옵니다. 이름 칸을
          비우면 주소가 쓰이지만 그걸 알 방법이 화면에 없었습니다 --
          실제로 한 사용자가 여기서 막혀 핀이 엉뚱한 자리에 남았습니다.

          주소 칸 바로 아래입니다. 이 파일 위쪽에 적어둔 그대로, 버튼이
          무엇 바로 위/아래에 있는지가 곧 그 버튼의 목적어입니다. 처음에는
          이름으로 찾기 옆에 붙여뒀는데, 「이 주소로」라고 적혀 있어도 눈에
          들어오는 것은 그 위의 이름 칸이었습니다.

          사람이 주소를 고쳤을 때만 나옵니다. 검색이 써넣은 주소로 다시
          찾으면 구조적으로 같은 답이 돌아오니 낼 이유가 없습니다.
        */}
        {showAddressSearch && (
          <button
            type="button"
            className="location-step__find location-step__find--address"
            onClick={() => search(address.trim())}
            disabled={finding}
          >
            이 주소로 찾기
          </button>
        )}
        {/*
          주소 칸과 지도 사이에 둡니다. 이 문구가 대조하라는 두 가지가
          바로 위와 바로 아래에 있어야 눈이 오갑니다.

          무엇이 틀렸다고 말하지 않습니다. 우리는 둘이 어긋났는지 모릅니다 --
          주소를 나중에 고쳤다는 것만 알 뿐, 고친 주소가 핀 자리와 맞을
          수도 있습니다. 아는 것보다 더 말하면 맞게 적은 사람에게 틀렸다고
          하는 셈입니다.
        */}
        {pinMismatch && (
          <p className="location-step__error" role="alert">
            주소와 지도 상 핀 위치가 일치하는지 다시 한번 확인해주세요.
          </p>
        )}
      </div>

      <div className="location-step__map">
        {children ?? (
          <p className="location-step__fallback">
            지도를 불러오지 못했어요. 「장소 이름으로 구글에서 찾기」를 누르면 위치를 잡아둘게요.
            확인은 못 하니 저희가 한 번 더 볼게요.
          </p>
        )}
      </div>

      {message && (
        <p className="location-step__error" role="status">
          {message}
        </p>
      )}
      {errors.location && <p className="location-step__error">{errors.location}</p>}

      {/*
        현재 위치는 찾기와 같은 급이 아닙니다.

        전에는 둘이 한 줄에 나란히 앉아 "둘 중 하나를 고르는 것"으로
        읽혔습니다. 실제로는 하나가 주된 길이고 하나는 그게 안 통할 때
        쓰는 보완재입니다 -- 구글이 못 찾았거나, 찾아준 자리가 실제와
        다르거나, 지금 그 자리에 서 있을 때.

        그래서 지도 아래입니다. 지도를 보고 "여기가 아닌데" 했을 때
        손이 닿는 자리가 여기입니다.
      */}
      <div className="location-step__actions">
        <button
          type="button"
          className="location-step__locate"
          onClick={locate}
          disabled={status === 'locating'}
        >
          {status === 'locating' ? '위치를 찾는 중…' : '지금 내 위치로 맞출게요'}
        </button>
      </div>

      {/*
        핀 안내는 지도 바로 아래이자 카테고리 칩 바로 위입니다.
        카테고리를 나중에 고르게 되면서 "공원이면 정문 말고 놀이터 자리"를
        핀을 놓은 뒤에야 읽게 됐습니다. 안내를 칩 곁에 두면 칩을 누르는
        순간 이 문구가 화면 안에서 바뀝니다.
      */}
      <p className="location-step__guide" aria-live="polite">
        {location
          ? (pinHint ?? '자동으로 지정된 위치가 정확하지 않으면 지도를 움직여 맞춰주세요.')
          : '지도를 움직여 핀을 그 자리에 맞춰주세요.'}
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
