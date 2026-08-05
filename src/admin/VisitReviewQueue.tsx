import { useState } from 'react';
import type { QueuedReview } from '../shared/review';
import { UndoBar } from './UndoBar';
import { VisitReviewCard } from './VisitReviewCard';
import type { ReviewDecideInput, ReviewRejectNote } from './adminApi';
import './ReviewQueue.css';

/**
 * 판정을 기다리는 후기 줄.
 *
 * 장소 줄(ReviewQueue)과 같은 규칙입니다 -- 한 번에 한 건, "나중에"는 서버를
 * 부르지 않고 뒤로만 보내고, 실패하면 카드를 넘기지 않고, 직전 한 건은
 * 되돌립니다. 껍데기 CSS도 그쪽 것을 그대로 씁니다.
 *
 * 그래도 파일을 나눕니다. 두 줄이 다루는 것이 달라서입니다 -- 후기 판정은
 * 사진 목록을 함께 들고 다니고, 되돌리기 문구도 "이 후기를 내렸어요"입니다.
 * 하나로 합치면 두 갈래 if가 함수마다 생깁니다.
 */

export interface VisitReviewQueueProps {
  reviews: QueuedReview[];
  onDecide: (input: ReviewDecideInput) => Promise<{ ok: boolean; message?: string }>;
  /** 판정이 저장된 뒤 목록을 다시 받아옵니다. */
  onRefresh: () => void;
}

/** 방금 판정한 것. 되돌리기 띠가 이걸 봅니다. */
interface LastDecision {
  review: QueuedReview;
  decision: 'approve' | 'reject';
  label: string;
}

type Phase = { name: 'idle' } | { name: 'sending' } | { name: 'failed'; message: string };

export function VisitReviewQueue({ reviews, onDecide, onRefresh }: VisitReviewQueueProps) {
  /*
   * 미뤄둔 것.
   *
   * 서버를 부르지 않습니다. 이 목록에 담아 줄 뒤로 보낼 뿐이라 새로고침하면
   * 원래 자리로 돌아옵니다. 판단이 안 서는 건에 아무것도 기록하지 않는 것이
   * 요점입니다.
   */
  const [skipped, setSkipped] = useState<string[]>([]);
  const [phase, setPhase] = useState<Phase>({ name: 'idle' });
  const [last, setLast] = useState<LastDecision | null>(null);

  const waiting = reviews.filter((review) => !skipped.includes(review.id));
  const deferred = reviews.filter((review) => skipped.includes(review.id));
  const queue = [...waiting, ...deferred];
  const current = queue[0];

  const send = async (
    input: ReviewDecideInput,
    review: QueuedReview,
    decision: 'approve' | 'reject',
    label: string,
  ) => {
    if (phase.name === 'sending') return;

    setPhase({ name: 'sending' });
    const result = await onDecide(input);

    if (!result.ok) {
      /*
       * 카드를 넘기지 않습니다.
       *
       * 실패했는데 다음 카드로 넘어가면 그 건이 처리된 것처럼 보입니다.
       * 사진을 빼둔 것도 그대로 남아야 다시 고르지 않습니다.
       */
      return setPhase({ name: 'failed', message: result.message ?? '보내지 못했어요.' });
    }

    setPhase({ name: 'idle' });
    setLast({ review, decision, label });
    setSkipped((ids) => ids.filter((id) => id !== review.id));
    onRefresh();
  };

  const undo = async () => {
    if (!last) return;

    // 되돌리기도 판정입니다. 서버는 지금 상태가 방금 만든 그것일 때만 바꿉니다.
    const target = last.decision === 'approve' ? 'approved' : 'rejected';
    setPhase({ name: 'sending' });
    const result = await onDecide({ id: last.review.id, from: target, decision: 'undo' });

    setPhase(
      result.ok
        ? { name: 'idle' }
        : { name: 'failed', message: result.message ?? '되돌리지 못했어요.' },
    );
    if (result.ok) {
      setLast(null);
      onRefresh();
    }
  };

  if (!current) {
    return (
      <section className="review-queue review-queue--empty">
        {/* 오류처럼 보이면 안 됩니다. 대부분의 날은 이게 정상입니다. */}
        <p className="review-queue__empty">지금 볼 후기가 없어요.</p>
        {last && <UndoBar label={last.label} onUndo={undo} onDismiss={() => setLast(null)} />}
      </section>
    );
  }

  return (
    <section className="review-queue">
      <p className="review-queue__progress" aria-live="polite">
        {queue.length}건 남음
      </p>

      <VisitReviewCard
        key={current.id}
        review={current}
        placeSummary={current.placeSummary}
        sending={phase.name === 'sending'}
        /*
         * 승인은 카드가 고른 사진 목록을 그대로 실어 보냅니다. 여기서 다시
         * 계산하지 않습니다 -- 무엇을 뺐는지 아는 것은 카드뿐입니다.
         */
        onApprove={(keepPhotos) =>
          send(
            { id: current.id, from: current.status, decision: 'approve', keepPhotos },
            current,
            'approve',
            '올렸어요',
          )
        }
        onReject={(reason: ReviewRejectNote) =>
          send(
            { id: current.id, from: current.status, decision: 'reject', reason },
            current,
            'reject',
            '거절했어요',
          )
        }
        onSkip={() => setSkipped((ids) => [...ids, current.id])}
      />

      {phase.name === 'failed' && (
        <p className="review-queue__error" role="alert">
          {phase.message}
        </p>
      )}

      {last && <UndoBar label={last.label} onUndo={undo} onDismiss={() => setLast(null)} />}
    </section>
  );
}
