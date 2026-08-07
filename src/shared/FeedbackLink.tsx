import { feedbackFormUrl } from './feedbackForm';
import './FeedbackLink.css';

/**
 * 서비스에 하고 싶은 말을 받는 구글 폼으로 나가는 링크.
 *
 * 주소가 설정돼 있지 않으면 아무것도 그리지 않습니다. 그래서 이 컴포넌트를
 * 놓는 쪽은 조건문을 쓰지 않아도 됩니다 -- 같은 판단을 두 자리에서 하면
 * 언젠가 한 쪽만 고칩니다.
 *
 * 문구를 컴포넌트가 정하지 않고 받는 이유는, 이 링크가 놓이는 자리마다
 * 사용자가 방금 한 일이 다르기 때문입니다. 빈 결과 앞에서는 "이런 분류가
 * 없네요"이고 등록을 마친 뒤에는 "더 있었으면 좋겠는 게 있나요"입니다.
 * 같은 폼으로 가지만 같은 말을 걸 자리가 아닙니다.
 *
 * 새 탭으로 엽니다. 폼을 다 쓰고 뒤로 오면 지도가 처음부터 다시 뜨고,
 * 등록을 막 마친 사람은 방금 무엇을 보냈는지 적힌 화면을 잃습니다.
 */
export interface FeedbackLinkProps {
  /** 링크에 적히는 말. 화살표는 이쪽에서 붙이므로 넣지 마세요. */
  label: string;
  /** 테스트에서 갈아끼웁니다. */
  env?: ImportMetaEnv;
}

export function FeedbackLink({ label, env = import.meta.env }: FeedbackLinkProps) {
  const url = feedbackFormUrl(env);
  if (!url) return null;

  return (
    <a
      className="feedback-link"
      href={url}
      target="_blank"
      /*
       * noopener가 없으면 새로 열린 쪽이 window.opener로 우리 탭의 주소를
       * 바꿀 수 있습니다. 폼 주소는 우리가 넣는 값이지만, 이 한 줄이 없으면
       * 그 값을 잘못 넣었을 때 막을 것이 아무것도 없습니다.
       */
      rel="noopener noreferrer"
    >
      {label}
      {/*
        화살표는 글이 아니라 표시입니다. 읽어주면 "이런 분류가 있으면
        좋겠어요 오른쪽 화살표"가 되므로 숨깁니다. 바깥으로 나간다는
        사실은 아래 안내 문구가 대신 말합니다.
      */}
      <span className="feedback-link__arrow" aria-hidden="true">
        →
      </span>
      {/* 새 탭으로 열린다는 사실은 눈으로는 링크를 눌러봐야 압니다. 화면을
          못 보면 눌러보고도 모르므로 말로 붙여둡니다. */}
      <span className="visually-hidden">새 창으로 열려요</span>
    </a>
  );
}
