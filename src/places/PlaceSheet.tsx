import { useCallback, useEffect, useRef, type CSSProperties } from 'react';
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
  // 부모가 인라인 함수를 넘겨도 ref가 떼었다 붙었다 하지 않게 고정합니다.
  const onHeightRef = useRef(onHeightChange);
  useEffect(() => {
    onHeightRef.current = onHeightChange;
  }, [onHeightChange]);

  const measure = useCallback((node: HTMLElement | null) => {
    if (node) onHeightRef.current?.(node.getBoundingClientRect().height);
  }, []);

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
      role="dialog"
      aria-label={place.name}
      ref={measure}
      style={sheetColor(category)}
    >
      {/* 바텀시트에 손잡이가 없으면 미완성처럼 보입니다. */}
      <div className="place-sheet__grabber" aria-hidden="true" />

      <header className="place-sheet__header">
        <div className="place-sheet__heading">
          <h2 className="place-sheet__name">{place.name}</h2>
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
        시설 정보를 추천 이유보다 먼저 둡니다.
        훑는 데 반 초면 되는 쪽이 먼저 와야 합니다.

        원래 이 자리에는 같은 사실을 알약으로 요약한 줄이 있었고 목록이
        그 아래에 또 있었습니다. 채워진 속성이 셋 이하인 장소가 대부분이라
        요약과 목록이 통째로 겹쳤습니다. 요약을 지우고 목록을 올렸습니다.

        알약이 하던 "먼저 훑을 것"은 묶음 제목이 대신합니다. 굵은 제목이
        왼쪽 끝에 세로로 정렬되고 답이 그 아래 붙습니다. 주어 없이 가로로
        흐르던 알약보다 눈이 따라가기 쉽습니다.
      */}
      <AttributeGroups displays={displays} groups={groups} />

      <p className="place-sheet__summary">{place.summary}</p>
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
