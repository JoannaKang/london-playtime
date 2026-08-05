import { useId, useRef, useState } from 'react';
import { checkProse, MAX_PROSE } from '../shared/proseText';
import type { Category } from '../shared/taxonomy';
import type { ReviewSubmitter } from './submitReview';
import './ReviewForm.css';

export interface ReviewFormProps {
  placeId: string;
  placeName: string;
  /** 운영 중 카테고리가 내려갔을 수 있어 없을 수도 있습니다. */
  category?: Category;
  onSubmit: ReviewSubmitter;
  onCancel: () => void;
  /** 보내고 나서. 부르는 쪽이 완료 화면을 띄웁니다. */
  onDone: () => void;
}

/** 남은 글자를 알려주기 시작하는 지점. */
const COUNTER_FROM = MAX_PROSE - 20;

/**
 * 방문 후기 쓰기.
 *
 * 한 화면입니다. 단계도 진행 표시도 없습니다. 쓰는 사람은 이미 그 장소를
 * 알고 있고 남길 것은 보통 두세 문장입니다. 등록 폼처럼 세 단계를 거치게
 * 만들면 아무도 안 씁니다.
 */
export function ReviewForm({
  placeId,
  placeName,
  category,
  onSubmit,
  onCancel,
  onDone,
}: ReviewFormProps) {
  const fieldId = useId();
  const errorId = useId();

  const [body, setBody] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [detail, setDetail] = useState<string | undefined>(undefined);
  const [sending, setSending] = useState(false);
  const field = useRef<HTMLTextAreaElement>(null);

  const trimmed = body.trim();
  const left = MAX_PROSE - body.length;

  const send = async () => {
    /*
     * 보내기 전에 여기서도 봅니다.
     *
     * 서버가 다시 보므로 방어가 아니라 친절입니다. 왕복을 기다린 뒤에
     * "조금만 더 적어주세요"를 듣는 것과 누르는 즉시 듣는 것은 다릅니다.
     */
    const problem = checkProse(trimmed);
    if (problem === 'empty') return fail('다녀와서 알게 된 걸 한 줄 남겨주세요.');
    if (problem === 'short')
      return fail('조금만 더 적어주세요. 다른 부모가 갈지 말지 정하는 근거가 돼요.');
    if (problem === 'long') return fail(`너무 길어요. ${MAX_PROSE}자까지 돼요.`);
    if (problem === 'link') return fail('후기에는 링크를 넣을 수 없어요.');

    setSending(true);
    const result = await onSubmit({ placeId, body: trimmed });
    setSending(false);

    if (result.ok) return onDone();

    // 적은 내용을 지우지 않습니다. 다시 쓰라고 하면 아무도 다시 안 씁니다.
    setError(result.message);
    setDetail(result.detail);
    field.current?.focus();
  };

  const fail = (message: string) => {
    setError(message);
    setDetail(undefined);
    field.current?.focus();
  };

  return (
    <div className="review-form">
      <header className="review-form__header">
        <button
          type="button"
          className="review-form__cancel"
          onClick={onCancel}
          aria-label="그만두기"
        >
          {/* 문자 ✕는 기기마다 다르게 그려져 아마추어처럼 보입니다. */}
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false">
            <path
              d="M6 6 L18 18 M18 6 L6 18"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              fill="none"
            />
          </svg>
        </button>
        <h2 className="review-form__title">{placeName}</h2>
      </header>

      <div className="review-form__body">
        <label className="review-form__label" htmlFor={fieldId}>
          다녀와서 알게 된 걸 남겨주세요.
        </label>

        <textarea
          id={fieldId}
          ref={field}
          className="review-form__field"
          rows={5}
          value={body}
          /*
           * 예시는 카테고리 정의가 갖습니다. 공원에서 키즈 메뉴를 예로 들면
           * 도움이 아니라 이 서비스가 여기를 모른다는 증거가 됩니다.
           */
          placeholder={category?.reviewExample}
          aria-invalid={error !== null}
          aria-describedby={error ? errorId : undefined}
          onChange={(event) => {
            setBody(event.target.value);
            // 고치기 시작하면 오류를 내립니다. 다 고쳤는데 빨간 글씨가
            // 남아 있으면 뭘 더 해야 하는지 알 수 없습니다.
            if (error) setError(null);
          }}
        />

        {/*
          남은 글자는 끝에서만 알려줍니다. 처음부터 세면 300자를 채워야 하는
          것처럼 읽혀서, 두 문장이면 충분한 사람이 쓸 말을 지어내게 됩니다.
        */}
        {body.length >= COUNTER_FROM && (
          <p className="review-form__count" aria-live="polite">
            {left >= 0 ? `${left}자 남았어요` : `${-left}자 넘었어요`}
          </p>
        )}

        {error && (
          <p className="review-form__error" id={errorId} role="alert">
            {error}
            {/* 폰에는 개발자 콘솔이 없어서 화면이 유일한 창구입니다. */}
            {detail && <span className="review-form__detail">{detail}</span>}
          </p>
        )}
      </div>

      <div className="review-form__footer">
        <p className="review-form__note">
          관리자가 확인한 뒤 올라가요. 보내면 지울 수 없고, 이름은 남지 않아요.
        </p>
        <button
          type="button"
          className="review-form__send"
          onClick={send}
          disabled={sending || trimmed.length === 0}
        >
          {sending ? '보내는 중' : '보내기'}
        </button>
      </div>
    </div>
  );
}
