import { useState } from 'react';
import type { PlaceRecord } from '../shared/placeRow';
import type { ReviewNote } from '../shared/reviewNote';
import type { AttributeDefinition, Category } from '../shared/taxonomy';
import { ReviewCard } from './ReviewCard';
import { UndoBar } from './UndoBar';
import type { DecideInput, ReviseInput } from './adminApi';
import './ReviewQueue.css';

/**
 * 판정을 기다리는 줄.
 *
 * ReviewCard는 한 장만 압니다. 줄이 있다는 것도, 서버가 있다는 것도 모릅니다.
 * 이 컴포넌트가 그 나머지를 맡습니다 — 지금 몇 번째인지, 판정을 어디로
 * 보내는지, 실패하면 어떻게 되는지.
 *
 * fetch를 직접 부르지 않습니다. 그건 adminApi가 하고, 여기는 "다음에 뭘
 * 보여줄까"만 정합니다. 섞어두면 이 흐름을 테스트할 때마다 HTTP를 흉내내야
 * 합니다.
 */

export interface ReviewQueueProps {
  places: PlaceRecord[];
  categories: Category[];
  attributes: AttributeDefinition[];
  onDecide: (input: DecideInput) => Promise<{ ok: boolean; message?: string }>;
  /** 고친 값을 저장합니다. 카드는 id도 좌표도 모르므로 여기서 채웁니다. */
  onRevise: (input: ReviseInput) => Promise<{ ok: boolean; message?: string }>;
  /** 판정이 저장된 뒤 목록을 다시 받아옵니다. */
  onRefresh: () => void;
}

/** 방금 판정한 것. 되돌리기 띠가 이걸 봅니다. */
interface LastDecision {
  place: PlaceRecord;
  input: DecideInput;
  label: string;
}

type Phase = { name: 'idle' } | { name: 'sending' } | { name: 'failed'; message: string };

export function ReviewQueue({
  places,
  categories,
  attributes,
  onDecide,
  onRevise,
  onRefresh,
}: ReviewQueueProps) {
  /*
   * 미뤄둔 것.
   *
   * "나중에"는 서버를 부르지 않습니다. 이 목록에 담아 줄 뒤로 보낼 뿐이라,
   * 새로고침하면 원래 자리로 돌아옵니다. 판단이 안 서는 건에 아무것도
   * 기록하지 않는 것이 요점입니다.
   */
  const [skipped, setSkipped] = useState<string[]>([]);
  const [phase, setPhase] = useState<Phase>({ name: 'idle' });
  const [last, setLast] = useState<LastDecision | null>(null);

  // 미뤄둔 것을 뒤로 보냅니다. 목록 자체는 건드리지 않습니다.
  const waiting = places.filter((place) => !skipped.includes(place.id));
  const deferred = places.filter((place) => skipped.includes(place.id));
  const queue = [...waiting, ...deferred];
  const current = queue[0];

  const send = async (input: DecideInput, place: PlaceRecord, label: string) => {
    if (phase.name === 'sending') return;

    setPhase({ name: 'sending' });
    const result = await onDecide(input);

    if (!result.ok) {
      /*
       * 카드를 넘기지 않습니다.
       *
       * 실패했는데 다음 카드로 넘어가면 그 건이 처리된 것처럼 보입니다.
       * 제출 폼이 실패했을 때 적은 내용을 지우지 않은 것과 같은 원리입니다.
       */
      return setPhase({ name: 'failed', message: result.message ?? '보내지 못했어요.' });
    }

    setPhase({ name: 'idle' });
    setLast({ place, input, label });
    // 미뤄둔 표시도 지웁니다. 새 목록에는 이 건이 아예 없습니다.
    setSkipped((current) => current.filter((id) => id !== place.id));
    onRefresh();
  };

  const undo = async () => {
    if (!last) return;

    // 되돌리기도 판정입니다. 서버는 지금 상태가 방금 만든 그것일 때만 바꿉니다.
    const target = last.input.decision === 'approve' ? 'approved' : 'rejected';
    setPhase({ name: 'sending' });
    const result = await onDecide({ id: last.place.id, from: target, decision: 'undo' });

    setPhase(
      result.ok ? { name: 'idle' } : { name: 'failed', message: result.message ?? '되돌리지 못했어요.' },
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
        <p className="review-queue__empty">지금 볼 게 없어요.</p>
        {last && <UndoBar label={last.label} onUndo={undo} onDismiss={() => setLast(null)} />}
      </section>
    );
  }

  return (
    <section className="review-queue">
      <p className="review-queue__progress" aria-live="polite">
        {queue.length}건 남음
      </p>

      {/*
        key를 줍니다. 카드가 place.id 변화에 스스로 상태를 정리하지만,
        여기서도 새 카드로 갈아끼워 두면 그 계약에 기대지 않아도 됩니다.
      */}
      <ReviewCard
        key={current.id}
        place={current}
        category={categories.find((category) => category.slug === current.categorySlug)}
        attributes={attributes}
        geocodedAddress={current.geocodedAddress}
        sending={phase.name === 'sending'}
        onApprove={() =>
          send({ id: current.id, from: current.status, decision: 'approve' }, current, '승인했어요')
        }
        onReject={(reason: ReviewNote) =>
          send(
            { id: current.id, from: current.status, decision: 'reject', reason },
            current,
            '거절했어요',
          )
        }
        onSkip={() => setSkipped((ids) => [...ids, current.id])}
        /*
         * 카드가 모르는 것을 여기서 채웁니다.
         *
         * 좌표는 지금 값을 그대로 실어 보냅니다. 이 화면에서는 아직 핀을
         * 못 옮기지만, 서버는 좌표를 늘 받도록 되어 있습니다 -- 화면이
         * 안 보낸 값을 서버가 "안 바뀌었다"로 짐작하기 시작하면, 나중에
         * 핀 옮기기를 붙일 때 그 짐작이 어디에 걸려 있는지 알 수 없습니다.
         */
        onRevise={async (fixed) => {
          if (phase.name === 'sending') return { ok: false };

          setPhase({ name: 'sending' });
          const result = await onRevise({
            id: current.id,
            ...fixed,
            lat: current.location.lat,
            lng: current.location.lng,
          });

          /*
           * 실패해도 이 줄에는 아무것도 안 씁니다.
           *
           * 카드가 자기 화면에 이유를 띄웁니다. 여기서도 띄우면 같은 말이
           * 두 곳에 뜨는데, 하나는 고치던 칸 옆이고 하나는 카드 바깥이라
           * 어느 쪽이 방금 일어난 일인지 흐려집니다.
           */
          setPhase({ name: 'idle' });
          // 고친 값이 카드에 다시 그려져야 무엇이 저장됐는지 눈으로 봅니다.
          if (result.ok) onRefresh();
          return result;
        }}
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
