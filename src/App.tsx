import { useCallback, useEffect, useMemo, useState, type CSSProperties } from 'react';
import { useBootVeil } from './bootVeil';
import { AttributeFilterBar } from './filters/AttributeFilterBar';
import { CategoryFilterBar } from './filters/CategoryFilterBar';
import { chipCount, filterByChips } from './filters/chipMatch';
import { filterChipsForCategories } from './filters/filterChips';
import { createGoogleMapsLoader, type GoogleMapsLoader } from './maps/googleMapsLoader';
import { MapFocus } from './maps/MapFocus';
import { MapTapAway } from './maps/MapTapAway';
import { MapView } from './maps/MapView';
import { PlaceMarkers } from './places/PlaceMarkers';
import { PlaceSheet } from './places/PlaceSheet';
import { createPlacesFetcher } from './places/fetchApprovedPlaces';
import { createReviewsFetcher, type ReviewsFetcher } from './reviews/fetchReviews';
import { ReviewForm } from './reviews/ReviewForm';
import { postReview, type ReviewSubmitter } from './reviews/submitReview';
import { ClosureForm } from './edits/ClosureForm';
import { EditForm } from './edits/EditForm';
import { postEdit, type EditSubmitter } from './edits/submitEdit';
import { usePlaces, type PlacesFetcher } from './places/usePlaces';
import { usePlaceRoute } from './places/usePlaceRoute';
import { sharePlace } from './places/sharePlace';
import { useSheetExit } from './places/useSheetExit';
import { createPlaceFinder, type PlaceFinder } from './submit/findPlaceByName';
import { PinPicker } from './submit/PinPicker';
import { SubmitButton } from './submit/SubmitButton';
import { SubmitFlow } from './submit/SubmitFlow';
import { postDirectSubmission, postSubmission, type PlaceSubmitter } from './submit/submitPlace';
import { FeedbackLink } from './shared/FeedbackLink';
import type { Place } from './shared/place';
import { matchesPlaceCode, placeShareUrl } from './shared/placeUrl';
import { readAuthConfig, resumeSession } from './admin/adminSession';
import { useTaxonomy } from './taxonomy/useTaxonomy';

// 모듈 스코프에서 한 번만 만듭니다. 렌더마다 새로 만들면 지도를 다시 불러옵니다.
const defaultLoader = createGoogleMapsLoader(import.meta.env.VITE_GOOGLE_MAPS_API_KEY);
// 지도와 같은 키를 씁니다. 콘솔에서 이 키에 Places API를 함께 열어두었습니다.
const defaultFinder = createPlaceFinder(import.meta.env.VITE_GOOGLE_MAPS_API_KEY);
/*
 * 여기도 모듈 스코프입니다. 렌더마다 새 함수를 만들면 불러오기가 끝날 때마다
 * 다시 불러오기가 시작됩니다. 승인 화면에서 실제로 겪은 무한 루프입니다.
 */
const defaultPlaces = createPlacesFetcher(import.meta.env);
/*
 * 저장해둔 관리자 토큰이 있으면 되살립니다. 없으면 아무것도 하지 않습니다.
 *
 * 부모들 브라우저에는 저장된 것이 없어서 요청 한 번도 안 나갑니다 --
 * localStorage를 한 번 읽고 끝입니다. 이 함수가 모듈 스코프인 이유는 렌더마다
 * 새로 만들면 아래 효과가 매번 다시 돌기 때문입니다.
 */
const defaultResumeAdmin = async (): Promise<string | null> => {
  const config = readAuthConfig(import.meta.env);
  if (!config) return null;

  const session = await resumeSession(config);
  return session?.accessToken ?? null;
};
const defaultReviews = createReviewsFetcher(import.meta.env);

export interface AppProps {
  /** 테스트에서 SDK 로딩을 대신하기 위한 주입 지점입니다. */
  loadScript?: GoogleMapsLoader;
  /** 서버 함수가 붙기 전까지는 콘솔에 적기만 합니다. */
  submitPlace?: PlaceSubmitter;
  /** 이름으로 장소를 찾는 함수. 테스트에서 갈아끼웁니다. */
  findPlace?: PlaceFinder;
  /** 지도에 찍을 장소를 가져오는 함수. 기본값은 Supabase에서 승인된 것만 읽습니다. */
  fetchPlaces?: PlacesFetcher;
  /** 시트가 열린 장소의 후기를 가져옵니다. */
  loadReviews?: ReviewsFetcher;
  /** 후기를 서버로 보냅니다. */
  submitReview?: ReviewSubmitter;
  /** 시설 정보 정정 제안을 서버로 보냅니다. */
  submitEdit?: EditSubmitter;
  /**
   * 관리자 토큰을 되살립니다. 관리자가 아니면 null입니다.
   *
   * 이걸로 화면이 무엇을 감추거나 열지 않습니다. 토큰을 서버에 함께 보낼지만
   * 정합니다 -- 승인을 건너뛸지는 서버가 그 토큰을 확인하고 정합니다.
   */
  resumeAdmin?: () => Promise<string | null>;
}

/**
 * 코드가 가리키는 장소. 없거나 둘 이상이면 null.
 *
 * 둘 이상일 때 아무거나 고르지 않습니다. 링크를 받은 사람이 엉뚱한 장소를
 * 보고 「여기 가봤는데 아니던데」가 되는 것보다, 못 찾았다고 말하는 편이 낫습니다.
 */
function findByCode(places: Place[], code: string | null): Place | null {
  if (!code) return null;

  const found = places.filter((place) => matchesPlaceCode(place.id, code));
  return found.length === 1 ? found[0] : null;
}

export default function App({
  loadScript = defaultLoader,
  submitPlace = postSubmission,
  findPlace = defaultFinder,
  fetchPlaces = defaultPlaces,
  loadReviews = defaultReviews,
  submitReview = postReview,
  submitEdit = postEdit,
  resumeAdmin = defaultResumeAdmin,
}: AppProps) {
  const { places, status: placesStatus, retry: reloadPlaces } = usePlaces(fetchPlaces);

  /*
   * 첫 화면 가림막을 언제 걷을지.
   *
   * **둘을 한 사건으로 묶습니다.** 지도가 뜨는 것과 핀이 찍히는 것은
   * 우리에게나 다른 일이지 사용자에게는 「앱이 준비됐다」 하나입니다.
   * 핀 없는 지도는 로딩 중인 화면이 아니라 「여긴 아무것도 없네」라고
   * 읽히는 **틀린 답**이라, 따로 걷으면 그 오독을 우리가 만들게 됩니다.
   *
   * loading이 아니기만 하면 됩니다. 장소를 못 받았으면 그 안내를 보여줘야
   * 하니까요. 가림막을 걷는 조건은 성공이 아니라 「보여줄 것이 생겼나」입니다.
   */
  const [mapSettled, setMapSettled] = useState(false);
  const settleMap = useCallback(() => setMapSettled(true), []);
  useBootVeil(mapSettled && placesStatus !== 'loading');
  /*
   * 관리자면 접근 토큰, 아니면 null.
   *
   * 지도 화면에는 관리자용 버튼이 하나도 없습니다. 이 값은 오직 제출을 어느
   * 경로로 보낼지에만 씁니다.
   */
  const [adminToken, setAdminToken] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    void resumeAdmin().then((token) => {
      // 화면이 닫힌 뒤에 답이 오면 버립니다.
      if (alive) setAdminToken(token);
    });
    return () => {
      alive = false;
    };
  }, [resumeAdmin]);

  /**
   * 제출을 보냅니다. 관리자면 승인 줄을 건너뛰는 경로로 갑니다.
   *
   * 바로 올라간 경우에만 목록을 다시 받습니다. 승인 대기로 들어갔다면
   * 지도에 나올 것이 없어서, 다시 받아봐야 같은 목록입니다.
   */
  const sendPlace: PlaceSubmitter = async (draft) => {
    const result = adminToken
      ? await postDirectSubmission(draft, adminToken)
      : await submitPlace(draft);

    if (result.ok && result.approved) reloadPlaces();
    return result;
  };
  const { categories, attributes, groups } = useTaxonomy();
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  /*
   * 장소 자체가 아니라 id를 들고 있습니다. 그래야 목록이 다시 오거나
   * 필터에서 빠졌을 때 열려 있던 시트가 저절로 닫힙니다.
   *
   * 그 id를 주소에도 비칩니다. 링크 하나로 장소 하나를 보낼 수 있게 하려는
   * 것이고, 덤으로 뒤로가기가 시트를 닫습니다. 여는 길과 닫는 길이 이 훅
   * 하나로 모입니다 -- 닫는 길이 넷(닫기 버튼·지도 탭·아래로 끌기·Escape)이라
   * 판단이 흩어지면 그중 하나만 주소를 안 고치는 날이 옵니다.
   */
  const { placeCode: selectedCode, open: openPlace, close: closePlace } = usePlaceRoute();
  // 시트를 그린 뒤에야 높이를 알 수 있어서 상태로 들고 있습니다.
  const [sheetHeight, setSheetHeight] = useState(0);
  /*
   * 후기를 쓰는 중인지.
   *
   * 장소 등록과 달리 어느 장소에 쓰는지가 함께 필요한데, 그건 열려 있는
   * 시트가 이미 알고 있습니다. 그래서 불리언 하나면 충분합니다.
   */
  const [writingReview, setWritingReview] = useState(false);
  // 정정도 같은 이유로 불리언 하나입니다. 어느 장소인지는 시트가 압니다.
  const [editing, setEditing] = useState(false);
  // 폐업 신고도 같은 서버 경로를 쓰지만 화면은 따로입니다. 무게가 다릅니다.
  const [reportingClosed, setReportingClosed] = useState(false);

  /*
   * 방금 한 일의 결과를 알리는 한 줄.
   *
   * 불리언 셋(후기·정정·폐업)이었는데 문자열 하나로 합쳤습니다. 셋 다 같은
   * 자리에 같은 모양으로 뜨고 동시에 뜰 일이 없어서, 나뉘어 있던 것은
   * 문구뿐이었습니다. 무엇보다 리전을 하나만 두려면 자리도 하나여야 합니다.
   */
  const [toast, setToast] = useState<string | null>(null);

  const categoryPlaces = useMemo(
    () =>
      selectedCategories.length === 0
        ? places
        : places.filter((place) => selectedCategories.includes(place.categorySlug)),
    [places, selectedCategories],
  );

  /*
   * 속성 칩.
   *
   * 무엇을 그릴지는 고른 분류가 정하고, 그 목록은 정의에서 나옵니다.
   * 여기서는 속성 이름을 하나도 모릅니다.
   */
  const chips = useMemo(
    () => filterChipsForCategories(attributes, selectedCategories),
    [attributes, selectedCategories],
  );
  const [selectedChips, setSelectedChips] = useState<string[]>([]);
  /*
   * **켠 칩이 아니라 「지금 그려지는 칩 중에 켠 것」입니다.**
   *
   * 카페에서 에어컨을 켜고 공원으로 옮기면 공원에는 그 칩이 없습니다.
   * 그대로 걸러버리면 공원 핀이 0이 되는데 화면에는 그 이유가 어디에도
   * 없습니다 -- 등록 폼이 세션 H에 정확히 그 모양으로 막혔고,
   * keepUsableAttributes가 거기서 같은 일을 합니다.
   *
   * 지우지 않고 걸러내기만 하는 것이 요점입니다. 카페로 돌아오면 켜둔
   * 것이 그대로 있고, 카페 → 뮤지엄처럼 양쪽에 다 있는 칩은 아예 끊기지
   * 않습니다. 그건 「실내 중에 에어컨 있는 곳」이라는 한 질문입니다.
   */
  const activeChips = useMemo(
    () => chips.filter((chip) => selectedChips.includes(chip.id)),
    [chips, selectedChips],
  );

  const visiblePlaces = useMemo(
    () => filterByChips(categoryPlaces, activeChips),
    [categoryPlaces, activeChips],
  );

  /*
   * 칩을 눌렀는데 남는 장소가 없을 때.
   *
   * 이 말이 없으면 지도만 텅 비어서, 필터가 걸러낸 것인지 고장 난 것인지
   * 알 수가 없습니다. 새로 만든 분류는 반드시 이 상태로 시작하므로
   * 카테고리를 늘릴 때마다 이 자리를 지나갑니다.
   *
   * status를 함께 보는 이유는 아직 불러오는 중일 때도 places가 비어 있기
   * 때문입니다. 그때 이 말을 띄우면 "없다"고 단정해놓고 곧 핀이 돋아납니다.
   */
  const emptyFilter =
    placesStatus === 'ready' && selectedCategories.length > 0 && visiblePlaces.length === 0;
  /*
   * 빈 지도의 이유가 분류가 아니라 속성일 때.
   *
   * 이때 기존 문구(「고른 분류에는 아직 등록된 곳이 없어요」)는 **거짓말**입니다.
   * 분류에는 있습니다. 아무도 그 칸을 안 적었을 뿐입니다.
   */
  const emptyByChips = emptyFilter && activeChips.length > 0;

  /*
   * 목록을 통째로 못 받았을 때.
   *
   * 여기 아무것도 안 그리면 「걸러져서 없는 것」과 「못 받은 것」이 똑같은
   * 빈 지도가 됩니다. 앞엣것은 칩을 다시 누르라는 말이고 뒤엣것은 다시
   * 열어보라는 말이라, 한 화면으로 두면 어느 쪽에도 맞는 답을 못 줍니다.
   *
   * 링크로 장소 하나를 받고 처음 들어온 사람에게는 더 나쁩니다. 그 사람은
   * 이 화면을 「이 장소가 없어졌구나」로 읽고, 그 판정을 되돌릴 기회가 없습니다.
   */
  const loadFailed = placesStatus === 'error';

  const selectedPlace = findByCode(visiblePlaces, selectedCode);

  /*
   * 받은 링크의 장소를 못 찾았을 때.
   *
   * 주소가 아니라 상태로 들고 있습니다. 주소에서 죽은 id를 걷어내야
   * 새로고침이나 뒤로가기마다 같은 실패가 되살아나지 않는데, 주소를 지우면서
   * 안내까지 사라지면 아무 일도 없던 것이 됩니다.
   */
  const [linkMissing, setLinkMissing] = useState(false);
  const dismissMissing = useCallback(() => setLinkMissing(false), []);

  /*
   * 고른 장소가 목록에 아예 없으면 안내하고 주소를 걷습니다.
   *
   * ready일 때만 봅니다. 목록이 오기 전에는 어떤 id도 못 찾으므로, 이 조건이
   * 없으면 모든 공유 링크가 열자마자 「못 찾았어요」를 한 번 깜빡입니다.
   *
   * 필터에 걸려 안 보이는 경우는 여기서 안 봅니다. 시트가 열려 있는 동안에는
   * 필터 바를 그리지 않아서, 고른 장소가 필터에서 빠지는 일이 일어나지
   * 않습니다. 나중에 시트 위에 필터를 두게 되면 그때 이 자리로 돌아오세요.
   */
  useEffect(() => {
    if (placesStatus !== 'ready' || !selectedCode) return;
    if (findByCode(places, selectedCode)) return;

    setLinkMissing(true);
    closePlace();
  }, [placesStatus, selectedCode, places, closePlace]);

  /*
   * 지도를 눌렀을 때 무엇을 치울지.
   *
   * 시트가 열려 있으면 시트를, 죽은 링크 안내가 떠 있으면 그것을 치웁니다.
   * 둘 다 없으면 아무것도 듣지 않습니다 -- 첫 화면에서 지도를 누르는 것에도
   * 처리기가 붙는데, 거기서는 치울 것이 없습니다.
   */
  const mapTap = selectedPlace ? closePlace : linkMissing ? dismissMissing : null;

  /*
   * 열려 있는 장소를 남에게 보냅니다.
   *
   * 주소는 origin에서 새로 만듭니다. location.href를 쓰면 지금 주소에 달린
   * 것이 그대로 따라가는데, 이 서비스에는 ?debug가 있어서 디버그로 보던
   * 사람이 던진 링크가 받는 사람 전원을 디버그 모드로 들여보냅니다.
   *
   * **성공했을 때와 사용자가 그만뒀을 때는 아무 말도 하지 않습니다.** OS
   * 공유 시트가 떴다는 것 자체가 답이고, 스스로 닫은 사람에게 「복사했어요」는
   * 안 한 일을 했다는 거짓말입니다.
   */
  const shareSelected = async () => {
    if (!sheetPlace) return;

    const url = placeShareUrl(sheetPlace.id, window.location.origin);
    const outcome = await sharePlace(sheetPlace.name, url);

    if (outcome === 'copied') setToast('링크를 복사했어요. 붙여넣어 보내주세요.');
    /*
     * 실패는 반드시 말합니다. 복사는 시각 신호 말고는 일어난 일을 알 방법이
     * 없어서, 조용히 끝내면 「눌러도 반응 없는 버튼」이 됩니다.
     */
    if (outcome === 'failed') setToast('링크를 복사하지 못했어요.');
  };
  /*
   * 시트는 고른 장소가 사라진 뒤에도 잠깐 남아서 미끄러져 나갑니다.
   *
   * 그래서 시트를 그릴지는 selectedPlace가 아니라 이쪽이 정합니다. 폼들은
   * 그대로 selectedPlace를 봅니다 -- 나가는 중인 시트 위로 후기 폼이 열려
   * 있을 이유가 없습니다.
   */
  const { shown: sheetPlace, closing: sheetClosing } = useSheetExit(selectedPlace);

  return (
    <main className="app">
      {/*
        지도가 화면을 다 써야 하므로 제목은 시각적으로 숨깁니다.
        스크린 리더와 검색엔진에는 그대로 남습니다.
      */}
      <h1 className="visually-hidden">런던 나들이</h1>
      <MapView loadScript={loadScript} onSettled={settleMap}>
        <PlaceMarkers
          places={visiblePlaces}
          categories={categories}
          selectedPlaceId={selectedPlace?.id ?? null}
          onSelect={(place) => {
            // 다음 행동을 했으니 죽은 링크 안내는 걷습니다.
            dismissMissing();
            openPlace(place.id);
          }}
        />
        <MapFocus target={selectedPlace?.location ?? null} bottomInset={sheetHeight} />
        {/*
          지도를 누르면 열린 시트를 치웁니다.

          시트가 열려 있을 때만 듣습니다. 안 그러면 첫 화면에서 지도를
          누르는 것에도 처리기가 붙는데, 거기서는 치울 것이 없습니다.
        */}
        <MapTapAway onTap={mapTap} />
      </MapView>

      {submitting && (
        <SubmitFlow
          categories={categories}
          definitions={attributes}
          places={places}
          findPlace={findPlace}
          /*
           * 위치를 고르는 지도는 따로 만듭니다. 지도 인스턴스가 하나 더
           * 생기므로 지도 로드도 한 번 더 세어집니다. 뒤에 있는 지도를 옮겨
           * 쓰려면 그 DOM 노드를 들어 옮겨야 하는데, 그건 지도를 만든 쪽과
           * 쓰는 쪽의 경계를 무너뜨립니다. 폼을 여는 일은 지도를 보는 일보다
           * 훨씬 드물어서, 이 정도 값은 치를 만합니다.
           */
          renderMap={({ center, onChange }) => (
            /*
             * 동네가 보이는 배율에서 시작합니다. 처음부터 골목 하나가 화면을
             * 채우면, 위치 권한을 거부했거나 다른 동네를 등록하려는 사람은
             * 런던을 가로질러 밀어야 합니다. 좌표가 정해지면 핀이 알아서
             * 확대합니다.
             */
            <MapView loadScript={loadScript} zoom={14}>
              <PinPicker center={center} onChange={onChange} />
            </MapView>
          )}
          // 결과를 그대로 흘려보냅니다. 여기서 삼키면 실패가 성공처럼 보입니다.
          onSubmit={sendPlace}
          // 관리자면 보내는 순간 공개됩니다. 그 사실을 누르기 전에 알립니다.
          publishesNow={adminToken !== null}
          onCancel={() => setSubmitting(false)}
        />
      )}

      {selectedPlace && writingReview && (
        <ReviewForm
          placeId={selectedPlace.id}
          placeName={selectedPlace.name}
          category={categories.find((c) => c.slug === selectedPlace.categorySlug)}
          onSubmit={submitReview}
          onCancel={() => setWritingReview(false)}
          onDone={() => {
            setWritingReview(false);
            /*
             * 승인 전에는 지도에 안 보입니다. 그 말을 안 하면 다음에 열었을 때
             * 자기 글이 없는 걸 보고 「무시당했다」가 됩니다. 한 번 그렇게
             * 판정되면 두 번째 후기는 없습니다.
             */
            setToast('고마워요. 확인하고 올릴게요. 그때까지는 지도에 안 보여요.');
          }}
        />
      )}

      {selectedPlace && editing && (
        <EditForm
          place={selectedPlace}
          categories={categories}
          attributes={attributes}
          onSubmit={submitEdit}
          onCancel={() => setEditing(false)}
          onDone={() => {
            setEditing(false);
            /*
             * 후기와 달리 「지도에 안 보인다」가 아니라 「지금 값 그대로」가
             * 맞는 말입니다 -- 장소는 이미 지도에 있으니까요. 보낸 뒤 지도가
             * 그대로인 것을 보고 실패한 줄 알면 같은 제안을 몇 번씩 보냅니다.
             */
            setToast('고마워요. 확인하고 반영할게요. 그때까지는 지금 내용 그대로예요.');
          }}
          /*
           * 등록 폼과 같은 방식으로 지도를 넘깁니다. 지도를 만드는 자리를
           * 여기 한 군데로 유지하려는 것입니다 -- 폼이 스스로 만들면
           * MapView가 세 군데에서 생기고, 로더를 어디서 부르는지가 흩어집니다.
           *
           * 이쪽은 열었을 때만 그려집니다. 정정하러 오는 사람 대부분은
           * 속성 한 칸을 고치러 왔고, 그들에게 지도 로드를 물릴 이유가 없습니다.
           */
          renderMap={({ center, onChange }) => (
            <MapView loadScript={loadScript} zoom={17}>
              <PinPicker center={center} onChange={onChange} />
            </MapView>
          )}
        />
      )}

      {selectedPlace && reportingClosed && (
        <ClosureForm
          place={selectedPlace}
          onSubmit={submitEdit}
          onCancel={() => setReportingClosed(false)}
          onDone={() => {
            setReportingClosed(false);
            /*
             * 「반영할게요」가 아니라 「내릴게요」입니다. 보낸 사람이 무엇을
             * 신고했는지 되짚어주지 않으면 정정과 폐업 중 어느 쪽을 보냈는지
             * 헷갈립니다.
             */
            setToast('고마워요. 확인하고 내릴게요. 그때까지는 지도에 그대로예요.');
          }}
        />
      )}

      {/*
        방금 한 일의 결과를 알리는 한 줄.

        **리전이 먼저 있고 안쪽만 바뀝니다.** 예전에는 `role="status"`가 문구와
        같은 순간에 붙었는데, 그러면 낭독기가 지켜보기 시작하기 전에 이미 다
        끝나 있어서 대부분 아무 말도 하지 않습니다. 빈 결과 안내는 같은 이유로
        이미 고쳐져 있었고 토스트만 그 수정을 못 받았습니다.

        key를 문구로 둡니다. 다른 문구가 이어서 뜰 때 요소가 새로 만들어져야
        4초짜리 애니메이션이 처음부터 다시 돕니다. 안 그러면 두 번째 문구가
        첫 번째의 남은 시간만 보이고 사라집니다.

        시트가 열려 있으면 시트 바로 위에 답니다. 누른 자리가 화면 아래인데
        답이 맨 위에 뜨면 500px 떨어진 곳을 봐야 합니다 -- 후기·정정·폐업
        셋 다 폼만 닫히고 시트는 열린 채라 지금까지 계속 그랬습니다.
      */}
      <div role="status">
        {/*
          지금 화면이 말하려는 것이 한 자리에 모입니다.

          리전이 둘이면 「방금 한 일의 결과」와 「지금 화면이 왜 이런지」가
          서로 다른 자리에서 알려집니다. 둘이 동시에 뜰 일은 없으므로 나눌
          이유가 없고, 하나로 두면 어디를 지켜봐야 하는지가 분명해집니다.

          빈 div가 흐름에 남지만 안쪽이 전부 absolute라 높이가 0입니다.
        */}
        {toast && (
          <p
            key={toast}
            className={`app__toast${sheetPlace ? ' app__toast--over-sheet' : ''}`}
            style={{ '--sheet-h': `${sheetHeight}px` } as CSSProperties}
            onAnimationEnd={() => setToast(null)}
          >
            {toast}
          </p>
        )}

        {/*
          지도 위 안내들. 시트나 폼이 떠 있으면 그리지 않습니다 -- 지도가
          왜 이렇게 보이는지를 설명하는 말인데, 그 지도가 가려져 있으면
          설명할 것이 없습니다.
        */}
        {!sheetPlace && !submitting && (
          <>
            {loadFailed && (
              <div className="app__empty">
                <p className="app__empty-text">장소를 못 불러왔어요.</p>
                {/*
                다시 부를 길을 함께 둡니다.

                usePlaces가 retry를 돌려주는데 지금까지 제출 직후에만
                썼습니다. 대부분은 연결이 잠깐 끊긴 것이라, 새로고침을
                떠올리지 못한 사람에게는 이 버튼이 유일한 길입니다.
              */}
                <button type="button" className="app__retry" onClick={reloadPlaces}>
                  다시 시도
                </button>
              </div>
            )}
            {/*
            링크를 받고 왔는데 그 장소가 없을 때.

            이유를 지어내지 않습니다. 승인이 취소된 것인지, 폐업으로
            내려간 것인지, 주소가 잘린 것인지를 화면은 구별할 수 없습니다 --
            브라우저는 승인된 장소만 읽으므로 어느 쪽이든 결과가 똑같이
            「목록에 없음」입니다. 「문을 닫았어요」라고 단정하면 오타로 온
            사람에게 거짓말이고, 멀쩡히 영업 중인 가게를 폐업으로 알리는
            셈이 됩니다. 「~수 있어요」까지가 우리가 아는 전부입니다.

            토스트가 아닙니다. 4초는 지도 타일이 아직 오고 있을 시간이라,
            놓치면 남는 것이 아무 설명 없는 지도입니다. 사용자가 다음
            행동을 할 때까지 남아 있습니다.
          */}
            {linkMissing && (
              <div className="app__empty app__empty--notice">
                <p className="app__empty-text">
                  링크에 적힌 곳을 못 찾았어요.
                  <br />
                  내려갔거나 링크가 잘못됐을 수 있어요.
                </p>
              </div>
            )}
            {emptyByChips && (
              <div className="app__empty app__empty--notice">
                <p className="app__empty-text">
                  고른 조건을 확인한 곳이 아직 없어요.
                  <br />
                  없다는 뜻이 아니라, 아직 아무도 안 적었다는 뜻이에요.
                </p>
                {/*
                  되돌리는 길을 따로 안 만듭니다. 방금 누른 칩이 그 자리에
                  그대로 있습니다. 분류 제안 링크도 안 답니다 -- 여기는
                  분류가 아니라 빈 칸이 만든 화면입니다.
                */}
              </div>
            )}
            {emptyFilter && !emptyByChips && (
              <div className="app__empty">
                <p className="app__empty-text">
                  고른 분류에는 아직 등록된 곳이 없어요.
                  <br />
                  알고 계신 곳이 있으면 알려주세요.
                </p>
                {/*
                분류가 비어 있다는 것을 방금 본 사람입니다. "이 분류가
                아니라 저런 분류였으면"이라는 말이 나오는 유일한 순간이라
                여기 놓습니다. 폼 주소가 설정돼 있을 때만 그려집니다.
              */}
                <FeedbackLink label="이런 분류가 있으면 좋겠어요" />
              </div>
            )}
          </>
        )}
      </div>

      {sheetPlace ? (
        <PlaceSheet
          place={sheetPlace}
          closing={sheetClosing}
          category={categories.find((c) => c.slug === sheetPlace.categorySlug)}
          attributes={attributes}
          groups={groups}
          onClose={closePlace}
          onHeightChange={setSheetHeight}
          loadReviews={loadReviews}
          onWriteReview={() => setWritingReview(true)}
          onEdit={() => setEditing(true)}
          onReportClosed={() => setReportingClosed(true)}
          onShare={() => void shareSelected()}
        />
      ) : (
        // 시트가 열려 있으면 필터도 등록 버튼도 지웁니다. 지도 위에 뜨는
        // 것끼리 엄지가 닿는 자리를 두고 경쟁하면 잘못 누르게 됩니다.
        !submitting && (
          <>
            <SubmitButton onClick={() => setSubmitting(true)} />
            <CategoryFilterBar
              categories={categories}
              selected={selectedCategories}
              onChange={(next) => {
                dismissMissing();
                setSelectedCategories(next);
              }}
            />
            {/*
              세는 모수는 **분류까지만 걸러진 목록**입니다. 지금 지도에
              보이는 범위로 세면 지도를 밀 때마다 숫자가 바뀌어 칩 폭이
              흔들리고, 누르려던 칩이 손가락 밑에서 움직입니다.
            */}
            <AttributeFilterBar
              chips={chips}
              selected={selectedChips}
              countOf={(chip) => chipCount(categoryPlaces, chip, activeChips)}
              /*
               * 칩을 켤 때 아무 말도 하지 않습니다.
               *
               * 「확인된 곳만 보여요」를 띄워봤습니다 -- 「에어컨 4」가
               * 「런던에 에어컨 있는 곳이 넷」으로 읽히는데 실제로는 「넷만
               * 확인됐다」라서요. 맞는 말인데 **그 순간 아무도 안 물어본
               * 것에 답합니다.** 칩을 누른 사람은 에어컨 있는 곳을 보여
               * 달라고 한 것이지 데이터가 얼마나 찼는지를 물은 것이
               * 아닙니다. 「아무도 안 적었어요」는 이 지도가 부모들이 적어서
               * 만들어진다는 것을 이미 아는 사람에게만 말이 되기도 합니다.
               *
               * 그 말이 정말 필요한 순간은 **지도가 텅 빌 때** 하나뿐이고,
               * 그건 위의 emptyByChips 카드가 이미 맡고 있습니다. 나머지
               * 경우에는 칩에 적힌 숫자가 규모를 그대로 보여줍니다.
               */
              onChange={(next) => {
                dismissMissing();
                setSelectedChips(next);
              }}
            />
          </>
        )
      )}
    </main>
  );
}
