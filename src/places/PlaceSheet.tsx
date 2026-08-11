import { useCallback, useEffect, useId, useRef, useState, type CSSProperties } from 'react';
import { attributesForCategory } from '../shared/attributesForCategory';
import type { Place } from '../shared/place';
import type { PlaceReview } from '../shared/review';
import type { AttributeDefinition, AttributeGroup, Category } from '../shared/taxonomy';
import { useRadioKeys } from '../submit/useRadioKeys';
import { AttributeGroups } from './AttributeGroups';
import { PlaceLinkCard } from './PlaceLinkCard';
import { publicPhotoUrl } from '../reviews/photoUrl';
import { ReviewsPanel } from '../reviews/ReviewsPanel';
import { usePrefetchedReviews } from '../reviews/usePrefetchedReviews';
import { describeAttribute } from './describeAttribute';
import { describeFactsChecked } from './factsChecked';
import { useHorizontalSwipe } from './useHorizontalSwipe';
import { useSheetDrag } from './useSheetDrag';
import './PlaceSheet.css';

export interface PlaceSheetProps {
  place: Place;
  /** 운영 중 카테고리가 내려갔을 수 있어 없을 수도 있습니다. */
  category?: Category;
  attributes: AttributeDefinition[];
  groups?: AttributeGroup[];
  onClose: () => void;
  /**
   * 나가는 중인지. 화면에는 아직 있지만 사용자는 이미 닫았습니다.
   *
   * 시트가 스스로 정하지 않습니다 -- 닫히는 길이 닫기 버튼만이 아니라
   * 필터에서 카테고리가 빠지는 쪽도 있어서, 그건 시트가 아니라 이 시트를
   * 그릴지 정하는 쪽이 압니다. useSheetExit이 그 판단을 합니다.
   */
  closing?: boolean;
  /** 지도가 이 시트에 가린 만큼을 계산할 수 있도록 실제 높이를 알려줍니다. */
  onHeightChange?: (height: number) => void;
  /**
   * 후기를 쓰러 가는 길. 아직 없으면 버튼을 그리지 않습니다.
   *
   * 눌러도 아무 일도 안 나는 버튼을 두느니 없는 편이 낫습니다. 한 번 눌러보고
   * 반응이 없으면 그다음부터는 고장 난 화면으로 기억합니다.
   */
  onWriteReview?: () => void;
  /**
   * 시설 정보를 고치러 가는 길. 아직 없으면 링크를 그리지 않습니다.
   *
   * 후기 쓰기와 같은 규칙입니다 -- 눌러도 아무 일도 안 나는 자리를 두느니
   * 없는 편이 낫습니다.
   */
  onEdit?: () => void;
  /**
   * 문 닫은 곳을 알리러 가는 길. 아직 없으면 링크를 그리지 않습니다.
   *
   * 정정과 따로 둡니다. 한 칸을 고치는 일과 장소를 통째로 내리는 일은
   * 무게가 다릅니다.
   */
  onReportClosed?: () => void;
  /**
   * 이 장소를 남에게 보냅니다. 없으면 버튼을 그리지 않습니다.
   *
   * 무엇으로 보낼지(OS 공유 시트인지 주소 복사인지)는 여기서 안 정합니다.
   * 시트는 「눌렸다」만 알리고, 그 판단과 결과 알림은 App이 합니다 --
   * 플랫폼 API를 시트 안에 두면 미리보기와 스크린샷에서 시트만 그려볼 때
   * 그것까지 딸려옵니다.
   */
  onShare?: () => void;
  /**
   * 이 장소의 후기를 가져옵니다. 없으면 후기 탭이 늘 빈 자리를 보여줍니다.
   *
   * 넘기지 않아도 화면은 성립합니다. 후기를 아직 안 이은 화면(스크린샷 도구,
   * 미리보기)에서 시트만 그려보려는 경우가 있습니다.
   */
  loadReviews?: (placeId: string) => Promise<PlaceReview[]>;
}

const TABS = ['info', 'reviews'] as const;
type TabName = (typeof TABS)[number];

/**
 * 장소 상세.
 *
 * 전체 화면이 아니라 지도 아래쪽을 덮는 형태입니다. "이 근처 어디쯤인가"가
 * 판단의 절반이라, 지도를 지우면 정작 필요한 맥락이 사라집니다.
 *
 * 영업시간과 리뷰는 담지 않고 구글 지도로 넘깁니다. 우리가 저장해두면
 * 금방 낡는데, 아이 데리고 갔더니 문이 닫혀 있는 경험은 되돌릴 수 없습니다.
 */
export function PlaceSheet({
  place,
  category,
  attributes,
  groups = [],
  onClose,
  closing = false,
  onHeightChange,
  onWriteReview,
  onEdit,
  onReportClosed,
  onShare,
  loadReviews,
}: PlaceSheetProps) {
  const nameId = useId();
  const panelId = useId();

  /*
   * 시트가 열리는 순간 후기를 받기 시작합니다.
   *
   * 탭을 누른 뒤에 받으면 그 왕복 동안 패널이 비고, 그 빈 흰 면이 탭을
   * 넘길 때의 깜빡임입니다. 사람은 시트를 열고 추천 이유와 시설 정보를
   * 먼저 읽으므로, 그 사이에 받아두면 누르는 순간에는 이미 손에 있습니다.
   */
  const fetchReviews = usePrefetchedReviews(place.id, loadReviews);

  /*
   * 첫 프레임에는 화면 아래에 두었다가 다음 프레임에 놓아줍니다.
   *
   * 붙일 때는 이전 값이 없어서 전이가 안 돌고, 뗄 때 비로소 미끄러져
   * 올라옵니다. CSS의 @starting-style로도 되지만 그건 모르는 브라우저에서
   * 아무 움직임 없이 통째로 나타나고, 그러면 시트가 아래에서 온 것이
   * 아니라 지도를 한 번에 덮은 것으로 보입니다.
   *
   * 프레임을 두 번 기다립니다. 한 번만 기다리면 브라우저가 아직 첫 모습을
   * 그리기 전이라, 아래에 있었다는 사실 자체가 없던 일이 됩니다.
   */
  const [entering, setEntering] = useState(true);
  useEffect(() => {
    let second = 0;
    const first = requestAnimationFrame(() => {
      second = requestAnimationFrame(() => setEntering(false));
    });
    return () => {
      cancelAnimationFrame(first);
      cancelAnimationFrame(second);
    };
  }, []);

  /*
   * 아래로 끌어 닫습니다.
   *
   * 카드에서 **글을 읽는 자리만** 스크롤이 먼저입니다. 손잡이, 제목 줄,
   * 탭 줄, 버튼 줄은 애초에 스크롤하는 자리가 아니라 어디서 잡든 끌립니다.
   *
   * 처음에는 손잡이와 제목 줄만 허용했습니다. 그랬더니 카드 위쪽은 끌리고
   * 아래쪽은 안 끌렸습니다 -- 사용자가 보기에 같은 카드인데 위와 아래가
   * 다르게 동작하는 것은 규칙이 아니라 고장입니다.
   */
  const drag = useSheetDrag({
    onDismiss: onClose,
    canStart: (event) => {
      const from = event.target as Element | null;
      /*
       * 글을 읽는 자리에서는 스크롤이 먼저입니다. 맨 위까지 올라와 있을
       * 때만 끌기로 넘어갑니다 -- 읽다가 위로 올리려던 손짓이 시트를
       * 닫아버리면 읽던 자리를 잃습니다.
       */
      if (from?.closest?.('.place-sheet__panel')) return event.currentTarget.scrollTop <= 0;
      // 그 밖(손잡이, 머리, 탭 줄, 버튼 줄)은 애초에 스크롤하는 자리가 아닙니다.
      return true;
    },
  });

  const [tab, setTab] = useState<TabName>('info');
  // 다른 핀을 누르면 정보부터 다시 봅니다. 후기 탭인 채로 장소만 바뀌면
  // 방금 누른 곳이 어떤 곳인지 모르는 채로 남의 후기부터 읽게 됩니다.
  useEffect(() => setTab('info'), [place.id]);

  const tabKeys = useRadioKeys((index) => setTab(TABS[index]), 'tab');

  /*
   * 끝에서 더 밀면 아무 일도 없습니다.
   *
   * 첫 탭에서 오른쪽으로 밀었을 때 반대쪽 끝으로 도는 편이 짧을 때도 있지만,
   * 그건 답이 셋 이상일 때 이야기입니다. 둘뿐이면 "되돌아가려고 한 번 더"와
   * "끝에서 되감기"가 같은 손짓이 되어, 밀 때마다 왔다 갔다 합니다.
   */
  const swipe = useHorizontalSwipe((direction) => {
    const next = TABS.indexOf(tab) + direction;
    if (next >= 0 && next < TABS.length) setTab(TABS[next]);
  });

  // 부모가 인라인 함수를 넘겨도 ref가 떼었다 붙었다 하지 않게 고정합니다.
  const onHeightRef = useRef(onHeightChange);
  useEffect(() => {
    onHeightRef.current = onHeightChange;
  }, [onHeightChange]);

  const sheet = useRef<HTMLElement | null>(null);
  const attach = useCallback((node: HTMLElement | null) => {
    sheet.current = node;
    if (node) onHeightRef.current?.(node.getBoundingClientRect().height);
  }, []);

  /*
   * 닫을 때 원래 있던 자리로 포커스를 돌려놓습니다.
   *
   * 아래 포커스 이동 효과보다 먼저 선언해야 합니다. 효과는 적은 순서대로
   * 도는데, 순서가 뒤바뀌면 여기서 기억하는 "이전 요소"가 방금 우리가
   * 포커스를 준 시트 자신이 됩니다. 그러면 닫아도 제자리입니다.
   */
  useEffect(() => {
    const returning = document.activeElement as HTMLElement | null;
    return () => returning?.focus?.();
  }, []);

  /*
   * 열릴 때 시트로 포커스를 옮깁니다.
   *
   * 이 시트는 지도 위를 덮지만 모달이 아닙니다. 뒤의 지도를 계속 보라고
   * 만든 형태라 aria-modal을 붙이면 거짓말이 됩니다. 대신 포커스를 옮겨
   * "여기가 지금 읽을 곳"이라고 알립니다.
   *
   * place.id로 다시 도는 이유는 다른 핀을 눌러도 이 컴포넌트가 언마운트되지
   * 않기 때문입니다. 부모가 자리만 같으면 React는 같은 노드를 재사용하고,
   * 그러면 장소가 통째로 바뀌었는데 낭독은 아무 말도 하지 않습니다.
   *
   * ---- preventScroll이 반드시 있어야 합니다 ----
   *
   * 이 효과는 마운트 직후, 그러니까 시트가 아직 --entering이라 화면 아래로
   * 100% 내려가 있을 때 돕니다. 그냥 focus()를 부르면 브라우저가 "포커스
   * 받은 것이 화면 밖에 있네" 하고 **조상 상자를 스크롤해서** 그걸 화면
   * 안으로 끌어옵니다. 조상이 .app이고 overflow가 걸려 있어서 실제로
   * 스크롤됩니다.
   *
   * 그러면 지도까지 통째로 위로 밀려서, 시트가 아래에서 올라오는 것이
   * 아니라 화면 전체를 덮었다가 제자리로 돌아가는 것처럼 보입니다.
   * 서랍이 아니라 화면이 흔들리는 모습입니다.
   */
  useEffect(() => {
    sheet.current?.focus({ preventScroll: true });
  }, [place.id]);

  /*
   * 탭을 바꾸면 시트 높이가 달라집니다.
   *
   * 지도는 이 높이만큼을 가려진 것으로 보고 핀 위치를 잡습니다. 다시 재지
   * 않으면 후기 탭으로 옮긴 뒤 지도가 예전 높이로 계산해서, 방금 누른 핀이
   * 시트 뒤에 숨거나 엉뚱하게 위로 올라갑니다.
   */
  const measureNow = useCallback(() => {
    if (sheet.current) onHeightRef.current?.(sheet.current.getBoundingClientRect().height);
  }, []);

  useEffect(measureNow, [tab, measureNow]);

  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };

    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [onClose]);

  const displays = attributesForCategory(attributes, place.categorySlug).map((definition) =>
    describeAttribute(place, definition),
  );

  // 이름과 주소를 함께 넘겨야 같은 이름의 다른 지점으로 가지 않습니다.
  const query = encodeURIComponent(`${place.name} ${place.address}`);

  const checked = describeFactsChecked(place.factsCheckedAt);

  return (
    <aside
      className={[
        'place-sheet',
        entering && 'place-sheet--entering',
        closing && 'place-sheet--closing',
        drag.dragging && 'place-sheet--dragging',
      ]
        .filter(Boolean)
        .join(' ')}
      {...drag.handlers}
      /*
       * 나가는 중에는 낭독에서 감춥니다.
       *
       * 화면에는 아직 남아 있지만 사용자가 이미 닫은 것입니다. 그대로 두면
       * 닫기를 누른 뒤에도 낭독이 방금 닫은 시트 안을 계속 읽습니다.
       */
      aria-hidden={closing || undefined}
      // 제목을 가리킵니다. aria-label로 이름을 한 번 더 적으면 h2와 겹쳐
      // 같은 이름이 두 번 읽힙니다.
      aria-labelledby={nameId}
      // 포커스를 받되 Tab 순서에는 끼지 않습니다.
      tabIndex={-1}
      ref={attach}
      style={{
        ...sheetColor(category),
        /*
         * 끌린 자리는 인라인으로 둡니다. 다만 들어오는 중과 나가는 중에는
         * 안 씁니다 -- 그때는 표시(--entering, --closing)가 자리를 정하는데,
         * 인라인 값이 남아 있으면 그걸 이겨서 시트가 제자리에 붙어버립니다.
         */
        ...(!entering && !closing && (drag.dragging || drag.offset > 0)
          ? { transform: `translateY(${drag.offset}px)` }
          : null),
      }}
    >
      {/* 바텀시트에 손잡이가 없으면 미완성처럼 보입니다. */}
      <div className="place-sheet__grabber" aria-hidden="true" />

      <header className="place-sheet__header">
        <div className="place-sheet__heading">
          <h2 className="place-sheet__name" id={nameId}>
            {place.name}
          </h2>
          {/* 방금 누른 핀과 같은 색이라 "이 핀 = 이 카드"가 바로 읽힙니다. */}
          <p className="place-sheet__meta">{category?.label ?? place.categorySlug}</p>
        </div>
        <button type="button" className="place-sheet__close" onClick={onClose} aria-label="닫기">
          {/* 문자 ✕는 기기마다 다르게 그려져 아마추어처럼 보입니다. */}
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false">
            <path
              d="M6 6 L18 18 M18 6 L6 18"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              fill="none"
            />
          </svg>
        </button>
      </header>

      {/*
        정보와 방문 후기를 탭으로 가릅니다.

        한 스크롤에 몰아넣으면 둘이 세로를 놓고 다툽니다. 후기가 쌓일수록
        시설 정보가 아래로 밀리고, 반대로 후기를 접으면 아무도 안 펼칩니다.
        탭으로 가르면 각자 자기 높이를 온전히 씁니다.

        기본은 언제나 정보입니다. 3초 안에 답할 질문("여기 갈 만한가")의
        답이 그쪽에 있습니다.
      */}
      <div
        className="place-sheet__tabs"
        role="tablist"
        ref={tabKeys.ref}
        onKeyDown={tabKeys.onKeyDown}
      >
        {TABS.map((name) => (
          <button
            key={name}
            type="button"
            role="tab"
            id={`${panelId}-${name}-tab`}
            aria-selected={tab === name}
            aria-controls={`${panelId}-${name}`}
            // 고른 탭만 Tab 순서에 둡니다. 묶음 전체가 한 번에 들어오고 나갑니다.
            tabIndex={tab === name ? 0 : -1}
            className="place-sheet__tab"
            onClick={() => setTab(name)}
          >
            {name === 'info' ? '정보' : '방문 후기'}
          </button>
        ))}
      </div>

      <div
        className="place-sheet__panel"
        role="tabpanel"
        id={`${panelId}-${tab}`}
        aria-labelledby={`${panelId}-${tab}-tab`}
        tabIndex={0}
        /*
         * key로 탭 이름을 주어 넘길 때마다 새로 그립니다. 그래야 들어오는
         * 애니메이션이 다시 돕니다. 같은 노드를 재사용하면 내용만 바뀌고
         * 화면은 아무 일도 없던 것처럼 보입니다.
         */
        key={tab}
        {...swipe}
      >
        {tab === 'reviews' ? (
          <ReviewsPanel
            /*
             * 장소마다 새로 마운트합니다. useAsyncResource는 [attempt]로만
             * 다시 도는데, 다른 핀을 눌러도 이 시트는 언마운트되지 않습니다.
             *
             * 지금은 이것이 없어도 맞게 동작합니다 — 장소가 바뀌면 탭이
             * 정보로 돌아가고, 후기 탭을 다시 누를 때 패널이 새로 그려지기
             * 때문입니다. 그래도 두는 이유는 이 패널의 규칙("한 번 마운트에
             * 한 장소")을 탭이 어떻게 동작하는지와 무관하게 지키기 위해서입니다.
             * 탭 초기화를 나중에 누가 빼도 여기서 조용히 어긋나지 않습니다.
             */
            key={place.id}
            category={category}
            placeName={place.name}
            /*
             * 여기서 받기 시작하지 않습니다. 시트가 열릴 때 이미 시작했고,
             * 이 함수는 그때 만든 약속을 그대로 돌려줍니다.
             */
            load={fetchReviews}
            onWrite={onWriteReview}
            onSettled={measureNow}
          />
        ) : (
          <>
            {/*
              추천 이유가 이름 바로 아래입니다.

              한때 시설 정보를 위로 올려봤습니다. 산문은 읽는 데 몇 초가 걸리고
              목록은 훑으면 되니 급한 사람에게는 목록이 먼저라는 이유였는데,
              실제로 그려놓고 보니 추천 이유가 화면 밖으로 밀려났습니다.

              이 서비스에 장소를 올리는 사람이 쓰는 것은 추천 이유 한 줄이고,
              "왜 여기를 추천하는가"는 시설 목록이 대신 답해줄 수 없습니다.
              기저귀 갈이대 유무를 다 안다고 해서 갈지 말지가 정해지지 않습니다.
              훑기 쉬운 것과 먼저 알아야 하는 것은 다릅니다.

              알약 요약이 있던 자리이기도 합니다. 알약은 이 산문이 하던 일을
              나눠 갖지 못했습니다 — 같은 사실을 아래 목록과 두 번 그렸을 뿐입니다.
            */}
            <p className="place-sheet__summary">{place.summary}</p>

            {/*
              이 곳을 알게 된 경로. 추천 이유 바로 다음입니다.

              "왜 좋았나요"를 읽은 직후가 그 영상을 보고 싶어지는 자리입니다.
              시설 목록 뒤로 밀면 이미 갈지 말지 정한 뒤라 늦습니다.

              링크가 없는 장소가 대다수이므로 없으면 아무것도 그리지 않습니다.
              빈 자리를 두면 대다수 시트가 미완성으로 보입니다.
            */}
            {(place.links ?? []).length > 0 && (
              /*
                둘 이상이면 옆으로 밀어 봅니다.

                세로로 쌓으면 링크 두 개에 700px입니다. 시트가 링크로만
                채워지고, 아래 시설 목록과 후기는 아무도 못 봅니다. 후기
                사진이 같은 문제를 이미 이 방식으로 풀었습니다.
              */
              <div
                className={
                  (place.links ?? []).length > 1 ? 'place-links place-links--many' : 'place-links'
                }
              >
                {(() => {
                  const links = (place.links ?? []).map((link) => ({
                    link,
                    thumbUrl: publicPhotoUrl(link.thumbPath, import.meta.env),
                  }));
                  /*
                   * 그림이 하나라도 있으면 전부 틀을 잡습니다. 크기가 다르면
                   * 짧은 카드에 빈 자리가 크게 생겨 줄이 어긋나 보입니다.
                   *
                   * 아무도 없으면 맞출 상대가 없으므로 전부 한 줄짜리로
                   * 눕힙니다. 실제 주소가 아니라 그려질 주소로 따집니다 --
                   * 경로가 있어도 설정이 빠지면 그림은 안 나옵니다.
                   */
                  const framed = links.some((entry) => entry.thumbUrl);

                  return links.map(({ link, thumbUrl }) => (
                    <PlaceLinkCard
                      key={link.url}
                      link={link}
                      thumbUrl={thumbUrl}
                      framed={framed}
                    />
                  ));
                })()}
              </div>
            )}

            <AttributeGroups displays={displays} groups={groups} />

            <p className="place-sheet__address">{place.address}</p>

            {/*
              언제 적 이야기인지.

              시설 목록 바로 아래입니다 -- 그 목록에 붙는 단서라, 떨어뜨려
              놓으면 무엇에 대한 날짜인지 알 수 없습니다.

              모르면 아무 말도 하지 않습니다. 확인 시각이 없는 것은 "확인한
              적 없음"이 아니라 "알 수 없음"이고, 모르면서 오래됐다고 하면
              멀쩡한 정보를 의심하게 만듭니다.
            */}
            {checked && (
              <p
                className="place-sheet__checked"
                data-stale={checked.stale || undefined}
              >
                {checked.label}
                {/*
                  오래됐다는 말을 색이 아니라 글자로도 답니다. 색만으로
                  표시하면 색각 이상과 햇빛 아래에서 통째로 사라집니다.
                */}
                {checked.stale && <span className="place-sheet__stale"> · 오래됐어요</span>}
              </p>
            )}

            {/*
              정정 링크는 조용합니다.

              후기 쓰기는 권하는 행동이라 버튼이지만, 정정은 틀린 것을
              발견한 사람만 하는 행동입니다. 같은 무게로 두면 아무 문제
              없는데도 눌러보게 되고, 그렇게 열린 폼은 빈손으로 닫힙니다.
              찾는 사람 눈에만 띄면 됩니다.
            */}
            {(onEdit || onReportClosed) && (
              <div className="place-sheet__corrections">
                {onEdit && (
                  <button type="button" className="place-sheet__correct" onClick={onEdit}>
                    정보가 달라졌나요?
                  </button>
                )}
                {/*
                  폐업은 정정 아래입니다. 나란히 두지 않습니다 -- 위가 훨씬
                  자주 쓰는 길이고, 아래는 되돌리기 비싼 쪽입니다. 급히
                  누르다 아래를 먼저 만나면 안 됩니다.
                */}
                {onReportClosed && (
                  <button
                    type="button"
                    className="place-sheet__correct"
                    onClick={onReportClosed}
                  >
                    문을 닫았나요?
                  </button>
                )}
              </div>
            )}
          </>
        )}
      </div>

      <div className="place-sheet__actions">
        <a
          className="place-sheet__action place-sheet__action--primary"
          href={`https://www.google.com/maps/dir/?api=1&destination=${query}`}
          target="_blank"
          rel="noopener noreferrer"
        >
          길찾기
        </a>
        <a
          className="place-sheet__action place-sheet__action--hours"
          href={`https://www.google.com/maps/search/?api=1&query=${query}`}
          target="_blank"
          rel="noopener noreferrer"
        >
          영업시간·리뷰 보기
        </a>
        {/*
          공유는 링크가 아니라 버튼입니다.

          위의 둘은 눌리면 구글맵으로 **나갑니다**. 공유는 여기 머물면서
          OS 시트를 띄우고 돌아옵니다. 낭독에서 링크와 버튼이 다르게 읽히는
          것이 맞고, 아랫줄을 통째로 쓰는 것도 같은 이유입니다 -- 윗줄은
          나가는 것들, 아랫줄은 머무는 것.
        */}
        {onShare && (
          <button
            type="button"
            className="place-sheet__action place-sheet__action--share"
            onClick={onShare}
          >
            공유
          </button>
        )}
      </div>
    </aside>
  );
}

function sheetColor(category: Category | undefined): CSSProperties {
  const token = category?.colorToken ?? 'category-default';

  return {
    '--chip-tint': `var(--${token}-tint, var(--category-default-tint))`,
    '--chip-ink': `var(--${token}-ink, var(--category-default-ink))`,
  } as CSSProperties;
}
