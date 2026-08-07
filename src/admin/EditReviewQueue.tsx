import { useState } from 'react';
import type { QueuedEdit } from '../shared/placeEditRow';
import type { AttributeDefinition, Category } from '../shared/taxonomy';
import { EditReviewCard, type EditRejectNote } from './EditReviewCard';
import './ReviewQueue.css';

/**
 * 판정을 기다리는 정정 제안 줄.
 *
 * 장소 줄·후기 줄과 같은 규칙입니다 -- 한 번에 한 건, "나중에"는 서버를
 * 부르지 않고 뒤로만 보내고, 실패하면 카드를 넘기지 않습니다. 껍데기 CSS도
 * 그쪽 것을 그대로 씁니다.
 *
 * 되돌리기 띠만 없습니다. 앞의 두 줄에서 되돌리기는 status 한 칸을 되돌리는
 * 일이지만, 여기 승인은 places를 이미 고친 뒤라 되돌리려면 예전 값을 되써야
 * 합니다. 그 사이 또 누가 고쳤는지 알 수 없어서 안전하게 되돌릴 방법이
 * 없습니다. 잘못 승인한 값은 새 정정으로 고칩니다 -- 그게 이 서비스가 원래
 * 하는 일이기도 합니다.
 */

export interface EditReviewQueueProps {
  edits: QueuedEdit[];
  categories: Category[];
  attributes: AttributeDefinition[];
  onDecide: (input: EditDecision) => Promise<{ ok: boolean; message?: string }>;
}

/**
 * 카드가 정한 것. 서버로 보내는 모양은 부르는 쪽이 만듭니다.
 *
 * placeId를 함께 실어 보냅니다. 서버가 반영 직전에 그 장소를 다시 읽어야
 * 하는데, 제안 id만으로 찾게 하면 조회가 한 번 더 늘고 그 사이 값이 또
 * 바뀔 틈이 생깁니다.
 */
export type EditDecision =
  | {
      id: string;
      placeId: string;
      decision: 'approve';
      applyKeys: string[];
      applyCategory: boolean;
      applyLocation: boolean;
    }
  | { id: string; placeId: string; decision: 'reject'; reason: EditRejectNote };

type Phase = { name: 'idle' } | { name: 'sending' } | { name: 'failed'; message: string };

export function EditReviewQueue({
  edits,
  categories,
  attributes,
  onDecide,
}: EditReviewQueueProps) {
  /*
   * 미뤄둔 것.
   *
   * 서버를 부르지 않습니다. 이 목록에 담아 줄 뒤로 보낼 뿐이라 새로고침하면
   * 원래 자리로 돌아옵니다. 판단이 안 서는 건에 아무것도 기록하지 않는 것이
   * 요점입니다.
   */
  const [skipped, setSkipped] = useState<string[]>([]);
  const [phase, setPhase] = useState<Phase>({ name: 'idle' });

  const waiting = edits.filter((edit) => !skipped.includes(edit.id));
  const deferred = edits.filter((edit) => skipped.includes(edit.id));
  const queue = [...waiting, ...deferred];
  const current = queue[0];

  const send = async (input: EditDecision) => {
    if (phase.name === 'sending') return;

    setPhase({ name: 'sending' });
    const result = await onDecide(input);

    /*
     * 실패하면 카드를 넘기지 않습니다.
     *
     * 넘어가면 그 건이 처리된 것처럼 보입니다. 뺀 줄을 골라둔 것도 그대로
     * 남아야 다시 고르지 않습니다.
     */
    if (!result.ok) {
      return setPhase({ name: 'failed', message: result.message ?? '보내지 못했어요.' });
    }

    setPhase({ name: 'idle' });
    setSkipped((ids) => ids.filter((id) => id !== input.id));
  };

  if (!current) {
    return (
      <section className="review-queue review-queue--empty">
        {/* 오류처럼 보이면 안 됩니다. 대부분의 날은 이게 정상입니다. */}
        <p className="review-queue__empty">지금 볼 정정 제안이 없어요.</p>
      </section>
    );
  }

  return (
    <section className="review-queue">
      <p className="review-queue__progress" aria-live="polite">
        {queue.length}건 남음
      </p>

      <EditReviewCard
        key={current.id}
        edit={current}
        categories={categories}
        attributes={attributes}
        sending={phase.name === 'sending'}
        /*
         * 무엇을 반영할지는 카드가 정합니다. 여기서 다시 계산하지 않습니다 --
         * 어느 줄을 뺐는지, 어느 줄이 낡았는지 아는 것은 카드뿐입니다.
         */
        onApprove={(applyKeys, applyCategory, applyLocation) =>
          send({
            id: current.id,
            placeId: current.placeId,
            decision: 'approve',
            applyKeys,
            applyCategory,
            applyLocation,
          })
        }
        onReject={(reason) =>
          send({ id: current.id, placeId: current.placeId, decision: 'reject', reason })
        }
        onSkip={() => setSkipped((ids) => [...ids, current.id])}
      />

      {phase.name === 'failed' && (
        <p className="review-queue__error" role="alert">
          {phase.message}
        </p>
      )}
    </section>
  );
}
