import { useEffect, useRef, useState } from 'react';
import type { QueuedReview } from '../shared/review';
import type { ReviewRejectNote } from './adminApi';
import './VisitReviewCard.css';

/**
 * 방문 후기 한 건을 판정하는 카드.
 *
 * 장소 카드(ReviewCard)와 판정할 것이 다릅니다. 장소는 "실재하나, 핀이 맞나"를
 * 묻고 주소 대조와 외부 지도 링크가 필요하지만, 후기는 "광고인가, 사람을
 * 해치나, 이 장소 이야기인가"를 묻습니다. 필요한 건 글 전문과 사진입니다.
 *
 * 액션 바는 장소 카드와 완전히 같은 자리, 같은 순서입니다. 소파에서 위치
 * 기억으로 누르는 근육이라, 카드 종류마다 세 번째 자리가 다른 뜻이면
 * 사고가 납니다. 그래서 CSS도 그쪽 것을 그대로 씁니다.
 */

/** 후기 전용입니다. 사진을 받으므로 person이 있고, duplicate는 없습니다. */
const REJECT_REASONS: { code: ReviewRejectNote; label: string }[] = [
  { code: 'spam', label: '광고·스팸' },
  // 사진을 받는 후기에만 있는 사유입니다. 안내로 대부분 막고 나머지를 여기서.
  { code: 'person', label: '사람이 찍혔어요' },
  { code: 'thin', label: '내용이 없어요' },
];

export interface VisitReviewCardProps {
  review: QueuedReview;
  /** 이 장소의 추천 이유. 글만 떼어놓고는 광고인지 사실인지 판정할 수 없습니다. */
  placeSummary?: string;
  sending?: boolean;
  onApprove: (keepPhotos: string[]) => void;
  onReject: (reason: ReviewRejectNote) => void;
  onSkip: () => void;
}

export function VisitReviewCard({
  review,
  placeSummary,
  sending = false,
  onApprove,
  onReject,
  onSkip,
}: VisitReviewCardProps) {
  const nameId = `visit-name-${review.id}`;
  const reasonLabelId = `visit-reason-${review.id}`;

  const [rejecting, setRejecting] = useState(false);
  /** 뺀 사진의 경로. 기본은 전부 남깁니다. */
  const [dropped, setDropped] = useState<Set<string>>(new Set());

  const rejectButton = useRef<HTMLButtonElement>(null);
  const reasonGroup = useRef<HTMLDivElement>(null);
  /** 취소로 접었을 때만 포커스를 되돌립니다. 첫 렌더에서 뺏으면 안 됩니다. */
  const returning = useRef(false);

  /*
   * 다음 건으로 넘어가면 사유 화면을 접고 뺀 사진도 잊습니다.
   *
   * 이게 없으면 앞 카드에서 뺀 사진의 경로가 남아, 다음 후기의 사진이
   * 우연히 같은 자리에 있을 때 조용히 함께 빠집니다. 부모가 key를 주면
   * 풀리는 문제지만 그건 부모에게 떠넘긴 암묵 계약입니다.
   */
  useEffect(() => {
    setRejecting(false);
    setDropped(new Set());
  }, [review.id]);

  /*
   * 전환할 때 포커스를 옮깁니다. 반드시 렌더가 끝난 뒤입니다.
   *
   * 누르는 자리에서 바로 focus()를 부르면 돌아갈 버튼이 아직 없어서 아무
   * 일도 안 일어나는데, 그때 React가 DOM 노드를 재사용하는 바람에 방금 누른
   * "취소"가 그대로 "승인" 버튼이 되고 포커스가 거기 남습니다.
   */
  useEffect(() => {
    if (rejecting) return reasonGroup.current?.focus();
    if (!returning.current) return;

    returning.current = false;
    rejectButton.current?.focus();
  }, [rejecting]);

  const toggle = (path: string) =>
    setDropped((current) => {
      const next = new Set(current);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });

  const keep = review.photos.map((photo) => photo.path).filter((path) => !dropped.has(path));

  return (
    <article className="review-card visit-card" aria-labelledby={nameId}>
      <div className="review-card__body">
        <p className="review-card__meta">
          {/* 어느 장소의 후기인지가 먼저입니다. 글만으로는 판정할 수 없습니다. */}
          <time dateTime={review.createdAt}>{review.createdAt.slice(0, 10)}</time>
        </p>
        <h2 className="review-card__name" id={nameId}>
          {review.placeName ?? review.placeId}
        </h2>

        {placeSummary && (
          <>
            <p className="visit-card__label">등록자 글</p>
            {/*
              판정에 필요한 맥락입니다. "여기 그늘이 없어요"가 광고인지
              사실인지는 이 장소가 무엇인지 알아야 갈립니다.
            */}
            <p className="visit-card__quote">{placeSummary}</p>
          </>
        )}

        <p className="visit-card__label">새 후기</p>
        <p className="visit-card__text">{review.body}</p>

        {review.photos.map((photo, index) => {
          const url = review.photoUrls[index];
          const out = dropped.has(photo.path);

          return (
            <div key={photo.path} className="visit-card__photo" data-dropped={out || undefined}>
              {/*
                전체폭으로 크게 그립니다. 목록의 작은 썸네일 규칙을 여기 쓰면
                안 됩니다 — 얼굴이 찍혔는지는 작은 그림으로 못 봅니다.
                관리자 화면은 세로를 아끼는 화면이 아닙니다.
              */}
              {url ? (
                <img src={url} alt={`${review.placeName ?? '이 장소'} 사진 ${index + 1}`} />
              ) : (
                // 주소를 못 만든 경우입니다. 빈 자리를 남기지 않고 그렇게 말합니다.
                // 안 보이는 사진을 승인하면 그림 없는 후기가 지도에 올라갑니다.
                <p className="visit-card__photo-missing">사진을 불러오지 못했어요.</p>
              )}

              <button
                type="button"
                className="visit-card__drop"
                onClick={() => toggle(photo.path)}
                aria-pressed={out}
                disabled={sending}
              >
                {out ? '다시 넣기' : '이 사진 빼기'}
              </button>
            </div>
          );
        })}

        {/*
          몇 장이 빠지는지 숫자로 말합니다. 흐릿해진 그림만으로는 승인 버튼을
          누르는 순간 무엇이 올라가는지 확신할 수 없습니다.
        */}
        {dropped.size > 0 && (
          <p className="visit-card__dropped-note">
            사진 {dropped.size}장을 빼고 올립니다.
            {keep.length === 0 && ' 글만 올라가요.'}
          </p>
        )}
      </div>

      <div className="review-card__actions">
        {rejecting ? (
          <div
            className="review-card__reasons"
            role="group"
            aria-labelledby={reasonLabelId}
            ref={reasonGroup}
            tabIndex={-1}
          >
            <p className="review-card__reason-label" id={reasonLabelId}>
              왜 거절하나요?
            </p>
            <div className="review-card__reason-row">
              {REJECT_REASONS.map(({ code, label }) => (
                <button
                  key={code}
                  type="button"
                  className="review-card__action review-card__reason"
                  onClick={() => onReject(code)}
                  disabled={sending}
                >
                  {label}
                </button>
              ))}
            </div>
            {/*
              취소가 맨 아래 전폭입니다. 바로 앞 화면에서 이 자리는 "승인"이라,
              거절을 잘못 누른 걸 못 본 채 습관대로 여기를 누르면 그 한 번이
              거절 확정이 됩니다. 그 자리에 탈출구를 둡니다.
            */}
            <button
              type="button"
              className="review-card__action review-card__cancel"
              onClick={() => {
                returning.current = true;
                setRejecting(false);
              }}
              disabled={sending}
            >
              취소
            </button>
          </div>
        ) : (
          <div className="review-card__decisions">
            <button
              type="button"
              ref={rejectButton}
              className="review-card__action review-card__reject"
              onClick={() => setRejecting(true)}
              disabled={sending}
            >
              거절
            </button>
            <button
              type="button"
              className="review-card__action review-card__skip"
              onClick={onSkip}
              disabled={sending}
            >
              나중에
            </button>
            <button
              type="button"
              className="review-card__action review-card__approve"
              onClick={() => onApprove(keep)}
              disabled={sending}
            >
              승인
            </button>
          </div>
        )}
      </div>
    </article>
  );
}
