import './UndoBar.css';

/**
 * 되돌리기 띠.
 *
 * 확인 대화상자를 쓰지 않기로 한 대신 두는 안전망입니다. 이미 다음 카드로
 * 넘어간 뒤여도 직전 한 건은 되돌립니다.
 *
 * 스스로 사라지지 않습니다. 시간이 지나 사라지는 띠는 폰에서 읽기도 전에
 * 없어지고, 무엇보다 "몇 초 안에 눌러야 한다"는 압박이 판정을 서두르게
 * 합니다. 다음 판정을 하거나 직접 닫을 때까지 남습니다.
 *
 * 장소 줄과 후기 줄이 같은 것을 씁니다. 되돌리기는 판정하는 사람에게 같은
 * 약속이라, 줄마다 모양이나 자리가 다르면 그 약속이 흔들립니다.
 */

export interface UndoBarProps {
  /** 방금 무엇을 했는지. "승인했어요" 같은 완료형입니다. */
  label: string;
  onUndo: () => void;
  onDismiss: () => void;
}

export function UndoBar({ label, onUndo, onDismiss }: UndoBarProps) {
  return (
    <div className="undo-bar" role="status">
      <span className="undo-bar__label">{label}</span>
      <button type="button" className="undo-bar__action" onClick={onUndo}>
        되돌리기
      </button>
      <button
        type="button"
        className="undo-bar__close"
        onClick={onDismiss}
        aria-label="알림 닫기"
      >
        {/* 문자 ✕는 기기마다 다르게 그려져 아마추어처럼 보입니다. */}
        <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false">
          <path
            d="M6 6 L18 18 M18 6 L6 18"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            fill="none"
          />
        </svg>
      </button>
    </div>
  );
}
