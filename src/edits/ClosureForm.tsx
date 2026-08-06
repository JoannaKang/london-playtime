import { useId, useState } from 'react';
import { debugEnabled } from '../shared/debugMode';
import type { Place } from '../shared/place';
import { checkProse, MAX_PROSE } from '../shared/proseText';
import type { EditSubmitter } from './submitEdit';
import './EditForm.css';

/**
 * 문 닫은 곳 알리기.
 *
 * 정정 폼과 껍데기를 같이 씁니다. 보내는 곳도 같습니다 -- 서버가 보기에
 * 이것도 정정 제안 한 건이고, 다만 속성이 아니라 "이 장소를 지도에서
 * 내려주세요"라고 말할 뿐입니다.
 *
 * ---- 왜 정정 폼 안에 넣지 않았는가 ----
 *
 * 무게가 다릅니다. 속성 정정은 한 칸을 고치는 일이고 폐업은 장소를 통째로
 * 내리는 일입니다. 한 화면에 나란히 두면 두 문제가 생깁니다 -- 지나가다
 * 실수로 체크할 수 있고, 체크한 뒤에는 위쪽 속성 편집이 의미를 잃습니다.
 * 문 닫은 곳의 하이체어를 고칠 이유가 없으니까요.
 *
 * ---- 왜 여기만 글이 필수인가 ----
 *
 * 승인하면 지도에서 사라집니다. 되돌리기 비싼 판정이라 관리자가 근거 없이
 * 받으면 안 됩니다. 반대로 속성 하나 고치는 데 문장을 요구하면 아무도
 * 정정하지 않습니다 -- 그건 관리자가 지도에서 확인할 수 있는 종류의
 * 사실이고, 이건 아닙니다.
 */

/** 남은 글자를 알려주기 시작하는 지점. */
const COUNTER_FROM = MAX_PROSE - 20;

export interface ClosureFormProps {
  place: Place;
  onSubmit: EditSubmitter;
  onCancel: () => void;
  /** 보내고 나서. 부르는 쪽이 완료 화면을 띄웁니다. */
  onDone: () => void;
}

export function ClosureForm({ place, onSubmit, onCancel, onDone }: ClosureFormProps) {
  const fieldId = useId();
  const errorId = useId();

  const [note, setNote] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [detail, setDetail] = useState<string | undefined>(undefined);

  const trimmed = note.trim();

  const send = async () => {
    if (sending) return;

    const problem = checkProse(trimmed);
    if (problem === 'empty' || problem === 'short') {
      return setError('문을 닫았다는 걸 어떻게 아셨는지 한 줄 적어주세요.');
    }
    if (problem === 'long') return setError(`너무 길어요. ${MAX_PROSE}자까지 돼요.`);
    if (problem === 'link') return setError('링크는 넣을 수 없어요.');

    setSending(true);
    setError(null);
    setDetail(undefined);

    const result = await onSubmit({
      placeId: place.id,
      // 고치자는 값이 아니라 맥락입니다. 서버가 이 분류를 기준으로 봅니다.
      categorySlug: place.categorySlug,
      // 속성은 하나도 안 건드립니다. 내려달라는 말만 합니다.
      changes: {},
      closed: true,
      note: trimmed,
    });

    if (result.ok) return onDone();

    // 적은 내용을 지우지 않습니다. 다시 채우게 하면 두 번째는 안 합니다.
    setSending(false);
    setError(result.message);
    if (debugEnabled()) setDetail(result.detail);
  };

  return (
    <div className="edit-form">
      <header className="edit-form__header">
        <button
          type="button"
          className="edit-form__cancel"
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
        <h2 className="edit-form__title">{place.name}</h2>
      </header>

      <div className="edit-form__body">
        {/*
          무슨 일이 일어나는지 먼저 말합니다.

          적고 나서 보내기 위에서 처음 알게 되면 이미 마음을 정한 뒤입니다.
          되돌리기 어려운 판정일수록 그 사실이 앞에 와야 합니다.
        */}
        <p className="edit-form__warn">
          승인되면 이 장소는 지도에서 사라져요.
          <br />
          직접 확인하신 경우에만 알려주세요.
        </p>

        <label className="edit-form__label" htmlFor={fieldId}>
          문을 닫았다는 걸 어떻게 아셨나요?
        </label>
        <textarea
          id={fieldId}
          className="edit-form__field"
          value={note}
          onChange={(event) => {
            setNote(event.target.value);
            // 고쳐 쓰는 동안 붉은 글씨가 남아 있으면 아직 틀린 줄 압니다.
            if (error) setError(null);
          }}
          rows={4}
          maxLength={MAX_PROSE}
          placeholder="예) 지난주에 갔더니 임대 안내문이 붙어 있었어요."
          aria-describedby={error ? errorId : undefined}
          aria-invalid={error ? true : undefined}
          ref={(node) => node?.focus()}
        />

        {/* 끝까지 안 세어줍니다. 처음부터 세면 글자 수가 목표처럼 읽힙니다. */}
        {trimmed.length >= COUNTER_FROM && (
          <p className="edit-form__count" aria-live="polite">
            {MAX_PROSE - trimmed.length}자 남음
          </p>
        )}

        {error && (
          <p className="edit-form__error" id={errorId} role="alert">
            {error}
            {/* 폰에는 개발자 콘솔이 없어서 화면이 유일한 창구입니다. */}
            {detail && <span className="edit-form__detail">{detail}</span>}
          </p>
        )}
      </div>

      <div className="edit-form__footer">
        <p className="edit-form__note">관리자가 확인한 뒤 내려요. 그때까지는 지도에 그대로예요.</p>
        <button
          type="button"
          className="edit-form__send"
          onClick={send}
          disabled={sending || trimmed.length === 0}
        >
          {sending ? '보내는 중' : '보내기'}
        </button>
      </div>
    </div>
  );
}
