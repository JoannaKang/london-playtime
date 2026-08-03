import './SubmitButton.css';

/**
 * 지도에서 장소 등록을 시작하는 버튼.
 *
 * 동그란 + 하나로 두지 않고 글자를 함께 답니다. 이 서비스는 여러 사람이
 * 정보를 보태는 것이 전부인데, 보탤 수 있다는 사실 자체를 모르면 아무 일도
 * 일어나지 않습니다. 아이콘만으로는 "지도에 뭔가 추가"라는 뜻이 전해지지
 * 않습니다. 지도를 조금 가리더라도 글자를 붙이는 편이 낫습니다.
 *
 * 오른쪽 아래에 둡니다. 화면 위쪽은 한 손으로 닿지 않고, 아래쪽 전체 폭은
 * 이미 필터 칩이 쓰고 있습니다.
 */

export interface SubmitButtonProps {
  onClick: () => void;
}

export function SubmitButton({ onClick }: SubmitButtonProps) {
  return (
    <button type="button" className="submit-button" onClick={onClick}>
      <svg
        className="submit-button__plus"
        viewBox="0 0 24 24"
        width="18"
        height="18"
        aria-hidden="true"
        focusable="false"
      >
        <path
          d="M12 5v14M5 12h14"
          strokeWidth="2.5"
          strokeLinecap="round"
          fill="none"
          stroke="currentColor"
        />
      </svg>
      장소 등록
    </button>
  );
}
