import { useCallback, useEffect, useId, useRef, type CSSProperties } from 'react';
import { attributesForCategory } from '../shared/attributesForCategory';
import type { Place } from '../shared/place';
import type { AttributeDefinition, AttributeGroup, Category } from '../shared/taxonomy';
import { AttributeGroups } from './AttributeGroups';
import { describeAttribute } from './describeAttribute';
import './PlaceSheet.css';

export interface PlaceSheetProps {
  place: Place;
  /** 운영 중 카테고리가 내려갔을 수 있어 없을 수도 있습니다. */
  category?: Category;
  attributes: AttributeDefinition[];
  groups?: AttributeGroup[];
  onClose: () => void;
  /** 지도가 이 시트에 가린 만큼을 계산할 수 있도록 실제 높이를 알려줍니다. */
  onHeightChange?: (height: number) => void;
}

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
  onHeightChange,
}: PlaceSheetProps) {
  const nameId = useId();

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
   */
  useEffect(() => {
    sheet.current?.focus();
  }, [place.id]);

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

  return (
    <aside
      className="place-sheet"
      // 제목을 가리킵니다. aria-label로 이름을 한 번 더 적으면 h2와 겹쳐
      // 같은 이름이 두 번 읽힙니다.
      aria-labelledby={nameId}
      // 포커스를 받되 Tab 순서에는 끼지 않습니다.
      tabIndex={-1}
      ref={attach}
      style={sheetColor(category)}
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

      <AttributeGroups displays={displays} groups={groups} />

      <p className="place-sheet__address">{place.address}</p>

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
          className="place-sheet__action"
          href={`https://www.google.com/maps/search/?api=1&query=${query}`}
          target="_blank"
          rel="noopener noreferrer"
        >
          영업시간·리뷰 보기
        </a>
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
