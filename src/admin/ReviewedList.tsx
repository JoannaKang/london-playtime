import { useState } from 'react';
import './ReviewedList.css';

/**
 * 처리한 것을 훑어보는 목록.
 *
 * 판정 줄과 다른 모양입니다. 판정은 한 번에 하나씩 보고 결정하는 일이라
 * 카드가 맞지만, 여기는 "아까 그거 어디 갔지"에 답하는 자리입니다. 찾는
 * 것이 목록 어디쯤 있는지 훑어야 하는데 카드를 한 장씩 넘기게 하면 그
 * 훑기가 불가능합니다.
 *
 * 판정 버튼은 없습니다. 여기서 할 수 있는 것은 둘뿐입니다 -- 잘못한 판정을
 * 대기 줄로 되돌리는 것과, 이미 올린 장소를 지도에서 내리는 것.
 *
 * 세 줄(장소·후기·정정)이 이 컴포넌트를 같이 씁니다. 무엇을 처리했든
 * 훑을 때 필요한 것은 같습니다: 무엇을, 언제, 어떻게.
 */

export interface ReviewedRow {
  id: string;
  /** 무엇을 처리했는지. 장소 이름이거나 후기 첫머리입니다. */
  title: string;
  /** 어떻게 처리했는지. "올렸어요", "내렸어요 · 문 닫음" 같은 완료형입니다. */
  outcome: string;
  /** 언제. 없으면 자리를 비웁니다 -- 지어내지 않습니다. */
  when?: string;
  /**
   * 되돌리기를 눌렀을 때. 없으면 버튼을 그리지 않습니다.
   *
   * 되돌릴 수 없는 것이 있습니다 -- 정정 승인은 이미 장소를 고친 뒤라
   * 예전 값을 되쓸 방법이 없습니다.
   */
  onUndo?: () => void;
  /**
   * 지도에서 내리기를 눌렀을 때. 없으면 버튼을 그리지 않습니다.
   *
   * 이미 올라간 장소에만 붙습니다. 되돌리기도 지도에서 사라지게 하지만
   * 그건 대기 줄로 보내는 것이라 다시 판정해야 합니다. 문 닫았거나 잘못
   * 올린 곳은 거기서 끝내는 편이 맞습니다.
   */
  onRetire?: () => void;
}

export interface ReviewedListProps {
  rows: ReviewedRow[];
  /** 되돌리는 중인 줄. 그 줄의 버튼만 잠급니다. */
  undoing?: string;
  /** 대기 줄로 돌아가는 길. */
  onBack: () => void;
  /** 되돌리기가 실패했을 때 보여줄 말. */
  error?: string;
}

export function ReviewedList({ rows, undoing, onBack, error }: ReviewedListProps) {
  /*
   * 내리기를 누른 줄. 두 번 눌러야 실제로 내려갑니다.
   *
   * 이 목록은 훑는 자리라 손가락이 굴러가는 도중에 닿습니다. 한 번의
   * 실수로 지도에서 장소가 사라지면, 알아채기 전까지는 아무도 그 곳을 못
   * 봅니다. 되돌리기에는 이걸 안 붙입니다 -- 그건 대기 줄로 보낼 뿐이라
   * 잘못 눌러도 잃는 것이 없습니다.
   */
  const [confirming, setConfirming] = useState<string>();

  return (
    <section className="reviewed">
      <div className="reviewed__top">
        <p className="reviewed__count" aria-live="polite">
          {rows.length === 0 ? '처리한 게 없어요' : `최근 ${rows.length}건`}
        </p>
        <button type="button" className="reviewed__back" onClick={onBack}>
          대기 줄로
        </button>
      </div>

      {error && (
        <p className="reviewed__error" role="alert">
          {error}
        </p>
      )}

      {/*
        빈 목록도 오류가 아닙니다. 아직 아무것도 처리하지 않았을 뿐입니다.
      */}
      <ol className="reviewed__list" aria-label="처리한 것">
        {rows.map((row) => (
          <li key={row.id} className="reviewed__item">
            <div className="reviewed__what">
              <p className="reviewed__title">{row.title}</p>
              <p className="reviewed__meta">
                {row.outcome}
                {row.when && (
                  <>
                    {' · '}
                    <time dateTime={row.when}>{row.when.slice(0, 10)}</time>
                  </>
                )}
              </p>
            </div>

            <div className="reviewed__actions">
            {row.onRetire && (
              <button
                type="button"
                className="reviewed__retire"
                onClick={() => {
                  if (confirming !== row.id) return setConfirming(row.id);
                  setConfirming(undefined);
                  row.onRetire?.();
                }}
                // 다른 줄을 내리는 중이면 이 줄도 잠급니다. 두 건이 엇갈리면
                // 어느 것이 처리됐는지 화면과 실제가 어긋납니다.
                disabled={undoing !== undefined}
              >
                {confirming === row.id ? '정말 내릴까요?' : '지도에서 내리기'}
              </button>
            )}

            {row.onUndo && (
              /*
               * 되돌리기는 대기 줄로 보내는 것이지 반대 판정이 아닙니다.
               * 거절한 것을 여기서 곧바로 승인하게 두면, 훑어보다가 한 번의
               * 실수로 지도에 올라갑니다. 대기 줄에서 카드를 제대로 보고
               * 다시 판정하게 합니다.
               */
              <button
                type="button"
                className="reviewed__undo"
                onClick={row.onUndo}
                disabled={undoing !== undefined}
              >
                {undoing === row.id ? '되돌리는 중' : '대기 줄로 되돌리기'}
              </button>
            )}
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
