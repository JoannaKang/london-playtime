import './ReviewedList.css';

/**
 * 처리한 것을 훑어보는 목록.
 *
 * 판정 줄과 다른 모양입니다. 판정은 한 번에 하나씩 보고 결정하는 일이라
 * 카드가 맞지만, 여기는 "아까 그거 어디 갔지"에 답하는 자리입니다. 찾는
 * 것이 목록 어디쯤 있는지 훑어야 하는데 카드를 한 장씩 넘기게 하면 그
 * 훑기가 불가능합니다.
 *
 * 그래서 판정 버튼도 없습니다. 여기서 할 수 있는 것은 하나뿐입니다 --
 * 잘못한 판정을 대기 줄로 되돌리는 것.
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
          </li>
        ))}
      </ol>
    </section>
  );
}
