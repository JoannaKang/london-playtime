import { useEffect, useId, useRef } from 'react';
import { useAsyncResource } from '../data/useAsyncResource';
import type { PlaceReview } from '../shared/review';
import type { Category } from '../shared/taxonomy';
import { formatReviewDate } from './formatReviewDate';
import './ReviewsPanel.css';

export interface ReviewsPanelProps {
  /** 운영 중 카테고리가 내려갔을 수 있어 없을 수도 있습니다. */
  category?: Category;
  load: () => Promise<PlaceReview[]>;
  /** 후기를 쓰러 가는 길. 없으면 버튼을 그리지 않습니다. */
  onWrite?: () => void;
  /**
   * 내용이 정해져 높이가 달라졌을 때 알립니다.
   *
   * 지도는 시트 높이만큼을 가려진 것으로 보고 핀 자리를 잡습니다. 후기가
   * 도착하면서 시트가 길어지는데 아무도 안 알리면, 방금 누른 핀이 시트
   * 뒤에 숨은 채로 남습니다.
   */
  onSettled?: () => void;
}

/**
 * 방문 후기 목록.
 *
 * 부르는 쪽이 place.id를 key로 주어 장소마다 새로 마운트합니다. 그래야
 * useAsyncResource가 다시 돌고, 이전 장소의 후기가 화면에 남는 일도
 * 구조적으로 막힙니다.
 */
export function ReviewsPanel({ category, load, onWrite, onSettled }: ReviewsPanelProps) {
  const headingId = useId();
  const { status, data, error, retry } = useAsyncResource(load);

  const settledRef = useRef(onSettled);
  useEffect(() => {
    settledRef.current = onSettled;
  }, [onSettled]);

  useEffect(() => {
    if (status !== 'loading') settledRef.current?.();
  }, [status, data]);

  /*
   * 불러오는 동안에는 아무것도 그리지 않습니다.
   *
   * "불러오는 중"을 띄우면 대개 한 번 깜빡이고 사라집니다. 그 깜빡임이
   * 알려주는 것은 없고, 빈 자리가 곧 채워지는 것은 이미 익숙한 모습입니다.
   */
  if (status === 'loading') return null;

  if (status === 'error') {
    return (
      <div className="reviews reviews--failed">
        <p className="reviews__failed-text">
          {error instanceof Error ? error.message : '후기를 불러오지 못했어요.'}
        </p>
        <button type="button" className="reviews__retry" onClick={retry}>
          다시 시도
        </button>
      </div>
    );
  }

  const reviews = data ?? [];
  if (reviews.length === 0) return <ReviewsEmpty category={category} onWrite={onWrite} />;

  return (
    <div className="reviews">
      {/*
        화면에는 제목을 쓰지 않습니다. 탭이 이미 "방문 후기"라고 말하고 있고
        세로도 아깝습니다. 다만 낭독에서 목록이 갑자기 시작하면 무엇의 목록인지
        알 수 없어서, 들리기만 하는 제목을 둡니다.
      */}
      <h3 id={headingId} className="visually-hidden">
        방문 후기
      </h3>

      {/*
        ol입니다. 순서가 뜻을 갖습니다 — 최신이 위고, 그 정렬이 곧 정보입니다.
        role="list"를 명시하는 이유는 list-style: none을 주면 사파리가 목록
        의미를 버리기 때문입니다. 그러면 "목록, 항목 3개"가 안 들립니다.
      */}
      <ol className="reviews__list" role="list" aria-labelledby={headingId}>
        {reviews.map((review) => (
          <li key={review.id} className="reviews__item">
            {/* 화면은 거칠게, 기계는 정확하게. */}
            <time className="reviews__date" dateTime={review.createdAt}>
              {formatReviewDate(review.createdAt)}
            </time>
            <p className="reviews__body">{review.body}</p>
          </li>
        ))}
      </ol>

      {onWrite && (
        <button type="button" className="reviews__write" onClick={onWrite}>
          방문 후기 쓰기
        </button>
      )}
    </div>
  );
}

/**
 * 후기가 아직 없을 때.
 *
 * 빈 상자를 두지 않습니다. 이 자리의 유일한 목적은 첫 후기를 받아내는 것이고,
 * 빈 화면에서 사람이 움직이는 건 아무것도 없다는 사실 때문이 아니라
 * 무엇을 쓰면 되는지 알 때입니다. 그래서 가운데 문장이 예를 듭니다.
 *
 * 예시는 카테고리 정의가 갖습니다. 공원에서 키즈 메뉴를 묻거나 카페에서
 * 물놀이터를 물으면, 예시가 도움이 아니라 이 서비스가 여기를 모른다는
 * 증거가 됩니다.
 */
export function ReviewsEmpty({ category, onWrite }: { category?: Category; onWrite?: () => void }) {
  const hint = category?.reviewHint;

  return (
    <div className="reviews__empty">
      <p className="reviews__empty-lead">아직 방문 후기가 없어요.</p>
      {/*
        정의가 갖는 것은 앞의 조각 하나뿐입니다. 뒷문장을 카테고리마다 따로
        두면 말투를 손볼 때 일곱 군데가 서로 어긋납니다.

        정의를 아직 못 읽었거나 카테고리가 내려간 경우에는 조각 없이 뒷문장만
        씁니다. 문장이 짧아질 뿐 뜻은 그대로입니다.
      */}
      <p className="reviews__empty-body">
        {hint ? `${hint} 같은 건 ` : ''}가보기 전에는 알 수가 없어요. 다녀오셨다면 한 줄
        남겨주세요.
      </p>
      {onWrite && (
        <button type="button" className="reviews__empty-cta" onClick={onWrite}>
          첫 후기 쓰기
        </button>
      )}
    </div>
  );
}
