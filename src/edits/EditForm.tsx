import { useState, type ReactNode } from 'react';
import { debugEnabled } from '../shared/debugMode';
import type { Coordinates, Place } from '../shared/place';
import type { AttributeDefinition, Category } from '../shared/taxonomy';
import { AttributeStep } from '../submit/AttributeStep';
import { CategoryChoice } from '../submit/CategoryChoice';
import { MAX_LINK } from '../shared/placeLink';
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
 * 이름과 주소는 여기서 못 고칩니다. 구글맵 검색과 일치해야 하는 값이라
 * 열면 관리자가 판정마다 지도를 열어 대조해야 합니다. 추천 이유도 마찬가지로
 * 빠져 있습니다 -- 등록한 사람이 쓴 글이고, 뒷사람 이야기는 방문 후기로
 * 쌓입니다.
 *
 * 핀 자리는 고칠 수 있습니다. 이름·주소와 성격이 다릅니다 -- 그 자리에
 * 서 본 사람이 구글맵보다 잘 알고, 이 서비스는 등록할 때부터 핀을 손으로
 * 찍게 합니다. 다만 지도를 늘 펼쳐두지는 않습니다. 정정하러 오는 사람은
 * 대개 속성 한 칸을 알고 왔고, 안 쓰는 지도를 띄우면 지도 로드가 한 번
 * 더 세어집니다. 눌렀을 때만 엽니다.
 */

export interface EditFormProps {
  place: Place;
  categories: Category[];
  attributes: AttributeDefinition[];
  onSubmit: EditSubmitter;
  onCancel: () => void;
  /** 보내고 나서. 부르는 쪽이 완료 화면을 띄웁니다. */
  onDone: () => void;
  /**
   * 핀을 옮길 지도. SubmitFlow와 같은 모양으로 받습니다.
   *
   * 완성된 요소가 아니라 함수인 이유도 같습니다 -- 지도 안의 핀이 이
   * 컴포넌트가 들고 있는 좌표와 양방향으로 이어져야 합니다.
   *
   * 없으면 「핀 위치가 틀렸어요」 자체가 안 나옵니다. 열어봐야 지도가 없는
   * 버튼은 없느니만 못합니다.
   */
  renderMap?: (props: {
    center: Coordinates | null;
    onChange: (location: Coordinates) => void;
  }) => ReactNode;
}

export function EditForm({
  place,
  categories,
  attributes,
  onSubmit,
  onCancel,
  onDone,
  renderMap,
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
  /*
   * 더하자는 링크.
   *
   * 지금 달린 것을 여기 채워두지 않습니다. 이 칸은 "고치기"가 아니라
   * "더하기"입니다 -- 채워두면 지우고 다른 것을 넣는 순간 앞의 것이
   * 사라지는 것처럼 보이는데, 승인은 목록에 더하기만 합니다.
   */
  const [link, setLink] = useState('');

  /*
   * 핀을 옮기는 중인지, 그리고 어디로 옮겼는지.
   *
   * 둘을 나눠 둡니다. 지도를 열었다가 안 움직이고 닫는 일이 흔한데, 하나로
   * 두면 "열었다"가 곧 "옮겼다"가 되어 지금 자리를 그대로 다시 보냅니다.
   * 서버가 같은 값을 걸러주긴 하지만, 관리자 줄에 아무것도 안 바뀌는 카드가
   * 서는 것은 막지 못합니다.
   */
  const [movingPin, setMovingPin] = useState(false);
  const [location, setLocation] = useState<Coordinates | null>(null);

  const changes = buildChanges(place.attributes, values);
  const categoryChanged = categorySlug !== place.categorySlug;
  const pinMoved =
    location !== null &&
    (location.lat !== place.location.lat || location.lng !== place.location.lng);
  // 링크만 더하는 것도, 핀만 옮기는 것도 보낼 거리입니다.
  const dirty =
    Object.keys(changes).length > 0 || categoryChanged || link.trim() !== '' || pinMoved;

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
      ...(link.trim() ? { link: link.trim() } : {}),
      ...(pinMoved && location ? { location } : {}),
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

        {/*
          핀 옮기기. 지도는 눌렀을 때만 옵니다.

          정정하러 오는 사람 대부분은 속성 한 칸을 알고 왔습니다. 지도를
          늘 띄우면 이 가벼운 화면이 무거워지고, 안 쓰는 지도 로드가 매번
          한 번씩 더 세어집니다.
        */}
        {renderMap && (
          <section className="edit-form__section">
            <h3 className="edit-form__label">핀 자리</h3>
            {movingPin ? (
              <>
                <p className="edit-form__guide">
                  {categories.find((c) => c.slug === categorySlug)?.pinHint ??
                    '핀이 그 자리에 있나요? 지도를 움직여 맞춰주세요.'}
                </p>
                <div className="edit-form__map">
                  {renderMap({
                    // 처음에는 지금 자리에서 시작합니다. 빈 지도에서 찾게
                    // 하면 고치려던 사람이 자기 동네부터 다시 찾아야 합니다.
                    center: location ?? place.location,
                    onChange: setLocation,
                  })}
                </div>
                <button
                  type="button"
                  className="edit-form__pin-cancel"
                  onClick={() => {
                    setMovingPin(false);
                    setLocation(null);
                  }}
                >
                  핀은 그대로 둘게요
                </button>
              </>
            ) : (
              <button
                type="button"
                className="edit-form__pin-open"
                onClick={() => setMovingPin(true)}
              >
                핀이 엉뚱한 데 있어요
              </button>
            )}
          </section>
        )}

        {/*
          링크는 속성 묶음 밖에 둡니다.

          그 묶음의 안내가 "직접 본 것만요"입니다. 릴스는 직접 본 것이
          아니라 인터넷에서 찾은 것이라 그 말과 어긋나고, 안에 끼우면
          안내가 이 칸에는 거짓말이 됩니다.
        */}
        <section className="edit-form__section">
          <h3 className="edit-form__label" id="edit-link-label">
            링크 더하기 <span className="edit-form__optional">(선택)</span>
          </h3>
          <p className="edit-form__guide" id="edit-link-hint">
            인스타 릴스나 홈페이지 주소요. 지금 달린 것은 그대로 두고 더합니다.
          </p>
          <input
            className="edit-form__input"
            type="url"
            inputMode="url"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            value={link}
            maxLength={MAX_LINK}
            placeholder="https://"
            aria-labelledby="edit-link-label"
            aria-describedby="edit-link-hint"
            onChange={(event) => setLink(event.target.value)}
          />
        </section>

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
