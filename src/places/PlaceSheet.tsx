import { useCallback, useEffect, useRef } from 'react';
import { attributesForCategory } from '../shared/attributesForCategory';
import type { Place } from '../shared/place';
import type { AttributeDefinition } from '../shared/taxonomy';
import { describeAttribute } from './describeAttribute';
import './PlaceSheet.css';

export interface PlaceSheetProps {
  place: Place;
  categoryLabel: string;
  attributes: AttributeDefinition[];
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
  categoryLabel,
  attributes,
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

  const badges = attributesForCategory(attributes, place.categorySlug)
    .map((definition) => describeAttribute(place, definition))
    .filter((text): text is string => text !== null);

  // 이름과 주소를 함께 넘겨야 같은 이름의 다른 지점으로 가지 않습니다.
  const query = encodeURIComponent(`${place.name} ${place.address}`);

  return (
    <aside className="place-sheet" role="dialog" aria-label={place.name} ref={measure}>
      <header className="place-sheet__header">
        <div>
          <h2 className="place-sheet__name">{place.name}</h2>
          <p className="place-sheet__meta">{categoryLabel}</p>
        </div>
        <button type="button" className="place-sheet__close" onClick={onClose} aria-label="닫기">
          ✕
        </button>
      </header>

      {badges.length > 0 && (
        <ul className="place-sheet__badges">
          {badges.map((text) => (
            <li key={text} className="place-sheet__badge">
              {text}
            </li>
          ))}
        </ul>
      )}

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
