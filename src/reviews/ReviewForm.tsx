import { useEffect, useId, useRef, useState } from 'react';
import { checkProse, MAX_PROSE } from '../shared/proseText';
import type { Category } from '../shared/taxonomy';
import type { ReviewSubmitter } from './submitReview';
import { uploadPhoto, type UploadedPhoto } from './uploadPhoto';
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
  /** 사진 한 장을 줄여서 올립니다. 테스트에서 갈아끼웁니다. */
  upload?: (file: Blob) => Promise<UploadedPhoto>;
}

/** 사용자가 든 예가 "입구"와 "피크닉 스팟" — 서로 다른 두 피사체입니다. */
const MAX_PHOTOS = 2;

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
  upload = uploadPhoto,
}: ReviewFormProps) {
  const fieldId = useId();
  const errorId = useId();
  const photoId = useId();

  const [body, setBody] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [detail, setDetail] = useState<string | undefined>(undefined);
  const [sending, setSending] = useState(false);
  const [photos, setPhotos] = useState<UploadedPhoto[]>([]);
  /*
   * 사진 오류를 글 오류와 따로 둡니다.
   *
   * 한 자리를 나눠 쓰게 했더니 사진이 안 올라간 뒤에 글을 이어 적기만 해도
   * 그 사실이 지워졌습니다. 그러면 사진이 붙은 줄 알고 보내게 되고, 보낸
   * 뒤에는 되돌릴 수도 없습니다. 실제로 그렇게 사진 없는 후기가 올라갔습니다.
   */
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const field = useRef<HTMLTextAreaElement>(null);
  const picker = useRef<HTMLInputElement>(null);

  /*
   * 미리보기 주소는 만든 만큼 놓아줘야 합니다.
   *
   * createObjectURL은 브라우저가 붙잡고 있는 참조라 스스로 사라지지 않습니다.
   * 사진을 골랐다 뺐다 반복하면 그만큼 메모리에 쌓입니다.
   */
  const previews = useRef(new Map<string, string>());
  useEffect(
    () => () => {
      for (const url of previews.current.values()) URL.revokeObjectURL(url);
      previews.current.clear();
    },
    [],
  );

  const previewOf = (photo: UploadedPhoto) => {
    const made = previews.current.get(photo.path);
    if (made) return made;

    const url = URL.createObjectURL(photo.blob);
    previews.current.set(photo.path, url);
    return url;
  };

  const addPhoto = async (file: File) => {
    setAdding(true);
    try {
      const photo = await upload(file);
      setPhotos((current) => [...current, photo]);
      setPhotoError(null);
    } catch (cause) {
      // 사진 쪽 오류는 이미 한국어이고 사용자가 고칠 수 있는 말입니다.
      setPhotoError(cause instanceof Error ? cause.message : '사진을 올리지 못했어요.');
    } finally {
      setAdding(false);
      // 같은 사진을 다시 고를 수 있게 비웁니다. 안 비우면 change가 안 나서
      // 뺐다가 같은 것을 다시 넣는 길이 막힙니다.
      if (picker.current) picker.current.value = '';
    }
  };

  const removePhoto = (path: string) => {
    const made = previews.current.get(path);
    if (made) {
      URL.revokeObjectURL(made);
      previews.current.delete(path);
    }
    setPhotos((current) => current.filter((photo) => photo.path !== path));
  };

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
    const result = await onSubmit({
      placeId,
      body: trimmed,
      photos: photos.map(({ path, width, height }) => ({ path, width, height })),
    });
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

        {/*
          사진은 선택입니다. 요구하면 집에서 떠올리며 쓰는 글이 통째로 막힙니다.
          다녀온 그 자리에서만 쓸 수 있는 기능이 되어버립니다.
        */}
        <div className="review-form__photos">
          <input
            ref={picker}
            type="file"
            accept="image/*"
            className="visually-hidden"
            id={photoId}
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void addPhoto(file);
            }}
          />

          {photos.length > 0 && (
            <ul className="review-form__thumbs">
              {photos.map((photo, index) => (
                <li key={photo.path} className="review-form__thumb">
                  {/*
                    alt를 비우면 장식으로 취급되어 낭독에서 통째로 사라집니다.
                    방금 무엇을 골랐는지는 못 봐도, 몇 장을 붙였는지는 알아야
                    "빼기" 버튼이 어느 것을 가리키는지 압니다.
                  */}
                  <img
                    src={previewOf(photo)}
                    alt={`고른 사진 ${index + 1}`}
                    width={photo.width}
                    height={photo.height}
                  />
                  <button
                    type="button"
                    className="review-form__drop"
                    onClick={() => removePhoto(photo.path)}
                    aria-label={`고른 사진 ${index + 1} 빼기`}
                  >
                    <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false">
                      <path
                        d="M6 6 L18 18 M18 6 L6 18"
                        stroke="currentColor"
                        strokeWidth="2.5"
                        strokeLinecap="round"
                        fill="none"
                      />
                    </svg>
                  </button>
                </li>
              ))}
            </ul>
          )}

          {photos.length < MAX_PHOTOS && (
            <label className="review-form__add" htmlFor={photoId} aria-disabled={adding}>
              {adding ? '올리는 중…' : `＋ 사진 (최대 ${MAX_PHOTOS}장)`}
            </label>
          )}

          {/*
            사진이 안 올라갔다는 사실은 보낼 때까지 남아 있어야 합니다.
            글을 이어 적는다고 사라지면 붙은 줄 알고 보내게 됩니다.
          */}
          {photoError && (
            <p className="review-form__error" role="alert">
              {photoError}
            </p>
          )}

          {/* 무엇을 찍어야 도움이 되는지는 카테고리마다 다릅니다. */}
          {category?.photoHint && <p className="review-form__hint">{category.photoHint}</p>}
          {/*
            "개인정보" 같은 법률 말투는 안 읽힙니다. 부모에게 통하는 말은
            "다른 집 아이"입니다 — 자기 아이를 지키고 싶은 마음이 그대로 남의
            아이를 지키는 근거가 됩니다. 뒷문장이 대안을 주는 것도 중요합니다.
            금지만 하면 "그럼 놀이터 사진은 못 찍나?"에서 멈춥니다.
          */}
          <p className="review-form__hint review-form__hint--warn">
            다른 집 아이 얼굴이 나온 사진은 올리지 말아주세요. 장소가 보이면 충분해요.
          </p>
        </div>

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
          관리자가 확인한 뒤 올라가요. 보내면 지울 수 없고, 이름은 남지 않아요.{' '}
          {/*
            사진이 오가는 화면이라 등록 폼보다 이 링크가 더 필요합니다.
            EXIF를 떼어내는 것도, 얼굴 나온 사진을 승인하지 않는 것도 방침에
            적혀 있는데, 그 사실을 알 길이 여기 말고 없습니다.
          */}
          <a
            className="review-form__legal"
            href="/privacy"
            target="_blank"
            rel="noopener noreferrer"
          >
            개인정보처리방침
          </a>
        </p>
        <button
          type="button"
          className="review-form__send"
          onClick={send}
          disabled={sending || adding || trimmed.length === 0}
        >
          {sending ? '보내는 중' : '보내기'}
        </button>
      </div>
    </div>
  );
}
