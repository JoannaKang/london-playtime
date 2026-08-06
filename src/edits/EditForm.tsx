import { useState } from 'react';
import { debugEnabled } from '../shared/debugMode';
import type { Place } from '../shared/place';
import type { AttributeDefinition, Category } from '../shared/taxonomy';
import { AttributeStep } from '../submit/AttributeStep';
import { CategoryChoice } from '../submit/CategoryChoice';
import { buildChanges } from './buildChanges';
import type { EditSubmitter } from './submitEdit';
import './EditForm.css';

/**
 * 시설 정보 고치기.
 *
 * 한 화면입니다. 고치러 온 사람은 보통 한 칸을 알고 왔습니다 -- 단계를
 * 만들면 그 한 칸에 닿기 전에 나갑니다.
 *
 * ---- 왜 빈 폼이 아니라 지금 값으로 시작하는가 ----
 *
 * 빈 폼이면 "안 건드림"과 "모름으로 바꿈"을 사용자가 표현할 방법이 없습니다.
 * 둘 다 빈칸으로 보이니까요. 지금 값을 채워두고 그 위를 고치게 하면 그
 * 구분이 저절로 생깁니다 -- 손대지 않은 칸은 원래 값 그대로고, 모름으로
 * 되돌린 칸은 비어 있습니다.
 *
 * 이름·주소·좌표는 여기서 못 고칩니다. 구글맵 검색과 일치해야 하는 값이라
 * 열면 관리자가 판정마다 지도를 열어 대조해야 합니다. 추천 이유도 마찬가지로
 * 빠져 있습니다 -- 등록한 사람이 쓴 글이고, 뒷사람 이야기는 방문 후기로
 * 쌓입니다.
 */

export interface EditFormProps {
  place: Place;
  categories: Category[];
  attributes: AttributeDefinition[];
  onSubmit: EditSubmitter;
  onCancel: () => void;
  /** 보내고 나서. 부르는 쪽이 완료 화면을 띄웁니다. */
  onDone: () => void;
}

export function EditForm({
  place,
  categories,
  attributes,
  onSubmit,
  onCancel,
  onDone,
}: EditFormProps) {
  /*
   * 장소의 속성을 통째로 복사해 시작합니다.
   *
   * 이 카테고리에 안 맞는 속성이 섞여 있을 수 있습니다 -- 운영 중에 정의가
   * 바뀌면 생기는 일입니다. 폼은 그런 칸을 그리지 않지만 값은 그대로 들고
   * 있어야 합니다. 빼고 시작하면 "지워주세요"라는 제안이 되어, 관리자가
   * 승인하는 순간 아무도 건드리지 않은 값이 조용히 사라집니다.
   */
  const [values, setValues] = useState<Record<string, unknown>>(() => ({ ...place.attributes }));
  const [categorySlug, setCategorySlug] = useState(place.categorySlug);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [detail, setDetail] = useState<string | undefined>(undefined);

  const changes = buildChanges(place.attributes, values);
  const categoryChanged = categorySlug !== place.categorySlug;
  const dirty = Object.keys(changes).length > 0 || categoryChanged;

  /*
   * 보내는 길이 둘입니다.
   *
   * 뭔가 고쳤으면 그 차이를 보내고, 아무것도 안 고쳤으면 "다 맞아요"를
   * 보냅니다. 뒤엣것이 없으면 가서 확인하고 온 사람이 빈손으로 돌아가야
   * 하는데, 그 확인은 마지막 확인 시각을 새로 고칠 수 있는 유일한
   * 근거입니다.
   */
  const send = async (confirming = false) => {
    if (sending) return;
    if (!confirming && !dirty) return;

    setSending(true);
    setError(null);
    setDetail(undefined);

    const result = await onSubmit({
      placeId: place.id,
      /*
       * 본 카테고리입니다. 바꾸자는 값이 아닙니다.
       *
       * 서버가 속성이 이 카테고리에 쓸 수 있는 것인지 보는 데 씁니다.
       * 바꾸자는 쪽을 여기 넣으면, 새 카테고리에서는 쓸 수 없는 속성을
       * 고친 제안이 통째로 거절됩니다.
       */
      categorySlug: place.categorySlug,
      changes,
      ...(categoryChanged ? { newCategorySlug: categorySlug } : {}),
      ...(confirming ? { confirmed: true } : {}),
    });

    if (result.ok) return onDone();

    // 고친 내용을 지우지 않습니다. 다시 채우게 하면 두 번째는 안 합니다.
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
        <section className="edit-form__section">
          <h3 className="edit-form__label">분류</h3>
          <CategoryChoice
            categories={categories}
            value={categorySlug}
            onChange={setCategorySlug}
          />
        </section>

        <AttributeStep
          definitions={attributes}
          categorySlug={categorySlug}
          values={values}
          onChange={setValues}
          title="지금 올라와 있는 내용"
          guide={
            <>
              달라진 것만 바꿔주세요. 직접 본 것만요.
              <br />
              손대지 않은 칸은 그대로 둡니다.
            </>
          }
          defaultExpanded
        />

        {error && (
          <p className="edit-form__error" role="alert">
            {error}
            {/* 폰에는 개발자 콘솔이 없어서 화면이 유일한 창구입니다. */}
            {detail && <span className="edit-form__detail">{detail}</span>}
          </p>
        )}
      </div>

      <div className="edit-form__footer">
        <p className="edit-form__note">
          {dirty
            ? '관리자가 확인한 뒤 반영돼요. 그때까지 지도는 그대로예요.'
            : '고칠 게 없다면 그대로 맞다고 알려주세요. 언제 확인했는지가 남아요.'}
        </p>
        {/*
          안 고쳤으면 버튼을 끄지 않고 뜻을 바꿉니다.

          꺼진 버튼은 "여기서 할 일이 없다"고 말합니다. 그런데 가서 보고 온
          사람에게는 할 일이 있습니다 -- 다 맞다고 말해주는 것. 그게 확인
          시각을 새로 고칠 수 있는 유일한 근거입니다.
        */}
        <button
          type="button"
          className="edit-form__send"
          onClick={() => send(!dirty)}
          disabled={sending}
        >
          {sending ? '보내는 중' : dirty ? '보내기' : '다 맞아요'}
        </button>
      </div>
    </div>
  );
}
