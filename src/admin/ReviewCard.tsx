import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { describeAttribute } from '../places/describeAttribute';
import { attributesForCategory } from '../shared/attributesForCategory';
import type { Coordinates, Place } from '../shared/place';
import type { FoundPlace, PlaceFinder } from '../submit/findPlaceByName';
import { REJECT_REASONS, type ReviewNote } from '../shared/reviewNote';
import type { AttributeDefinition, Category } from '../shared/taxonomy';
import { validateCore, type CoreField } from '../shared/validateDraft';
import './ReviewCard.css';

/**
 * 제출 한 건을 판정하는 카드.
 *
 * 목록을 만들지 않고 카드 한 장씩 넘기는 이유는, 이름과 주소만 보고 승인할 수
 * 있는 제출이 하나도 없기 때문입니다. 좌표가 맞는지, 추천 이유가 근거가 되는지는
 * 전부 상세에 있어서, 목록을 두면 모든 항목에 대해 반드시 상세로 들어가야 하는
 * 목록이 됩니다. 그건 목록이 아니라 관문입니다.
 *
 * 이 컴포넌트는 서버도 지도도 모릅니다. 판정은 전부 콜백으로 올립니다.
 * 이 화면의 어려운 문제는 "무엇을 보여줘야 판단이 되는가"이고, 그건 여기서
 * 끝나야 로그인이나 서버를 붙이기 전에 싸게 고칠 수 있습니다.
 */

/** 화면에 보이는 라벨과 묶음의 접근성 이름이 같은 문자열이어야 합니다. */
const REASON_LABEL_ID = 'review-card-reason-label';

export interface ReviewCardProps {
  place: Place;
  /** 운영 중 카테고리가 내려갔을 수 있어 없을 수도 있습니다. */
  category?: Category;
  attributes: AttributeDefinition[];
  /**
   * 제출된 좌표를 거꾸로 주소로 바꾼 결과. 제출 시점에 서버가 한 번 채웁니다.
   * 아직 없으면 그 줄을 그리지 않습니다.
   */
  geocodedAddress?: string;
  onApprove: () => void;
  onReject: (reason: ReviewNote) => void;
  /** 판단이 안 서는 건. DB를 건드리지 않고 줄 뒤로 보냅니다. */
  onSkip: () => void;
  /**
   * 고친 값을 보냅니다. 없으면 「고치기」가 그려지지 않습니다.
   *
   * 승인은 따로입니다. 고치고 나면 다시 이 카드로 돌아와 판정합니다 --
   * 고친 사람과 승인하는 사람이 같아도, 아니 같아서 더욱 두 번 봐야 합니다.
   */
  onRevise?: (fixed: {
    name: string;
    address: string;
    summary: string;
    lat: number;
    lng: number;
  }) => Promise<{ ok: boolean; message?: string }>;
  /**
   * 이름과 주소로 구글에서 장소를 찾습니다. 없으면 「핀 다시 찾기」가
   * 그려지지 않습니다.
   *
   * 지도를 넣지 않는 이유가 있습니다. 이 화면에서 핀이 틀리는 경우는
   * 대개 「주소는 맞는데 핀이 딴 동네」이고, 그건 지도를 밀어 맞추는
   * 문제가 아니라 주소를 다시 물어보면 되는 문제입니다. 정문이 아니라
   * 유모차 들어가는 문에 맞추는 일까지 하려면 그때 지도를 답니다.
   */
  findPlace?: PlaceFinder;
  /**
   * 앞선 판정을 아직 보내는 중인지.
   *
   * 판정은 결국 서버를 부릅니다. 한 손으로 훑다 손가락이 두 번 닿으면 두 번
   * 갑니다. 눌린 것이 보이게 두되 다시 눌리지는 않게 합니다.
   */
  sending?: boolean;
  /** 기다린 시간을 재는 기준. 테스트에서 고정할 수 있게 받습니다. */
  now?: Date;
}

export function ReviewCard({
  place,
  category,
  attributes,
  geocodedAddress,
  onApprove,
  onReject,
  onSkip,
  onRevise,
  findPlace,
  sending = false,
  now = new Date(),
}: ReviewCardProps) {
  const [rejecting, setRejecting] = useState(false);
  const rejectButton = useRef<HTMLButtonElement>(null);
  const reasonGroup = useRef<HTMLDivElement>(null);
  /** 취소로 접었을 때만 포커스를 되돌립니다. 첫 렌더에서 뺏으면 안 됩니다. */
  const returning = useRef(false);

  /*
   * 고치는 중인지와 무엇으로 고치고 있는지.
   *
   * 원본을 건드리지 않고 옆에 사본을 둡니다. 그만두면 사본만 버리면 되고,
   * 저장이 실패해도 적은 것이 그대로 남습니다 -- 제출 폼이 실패했을 때
   * 적은 내용을 지우지 않는 것과 같은 원리입니다.
   */
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(() => coreOf(place));
  const [errors, setErrors] = useState<Partial<Record<CoreField, string>>>({});
  const [failure, setFailure] = useState<string | null>(null);
  const editButton = useRef<HTMLButtonElement>(null);
  const nameField = useRef<HTMLInputElement>(null);
  const leavingEdit = useRef(false);

  /*
   * 핀을 옮기기로 했으면 그 자리, 아니면 null.
   *
   * null이 "안 건드림"입니다. 처음부터 place.location을 담아두면 옮긴
   * 것과 그대로인 것이 값으로 구분되지 않고, 화면이 「여기로 옮겨요」를
   * 언제 보여줄지 정할 수 없습니다.
   */
  const [pin, setPin] = useState<Coordinates | null>(null);
  /** 구글이 찾아준 것. 옮길지는 사람이 정합니다. */
  const [found, setFound] = useState<FoundPlace | null>(null);
  const [finding, setFinding] = useState(false);
  const [findError, setFindError] = useState<string | null>(null);

  /*
   * 다음 제출로 넘어가면 사유 화면을 접습니다.
   *
   * 이게 없으면 사유 화면이 뜬 채로 다음 카드가 들어오고, 그러면 새 제출을
   * 보지도 않고 거절할 수 있습니다. 부모가 key를 주면 풀리는 문제지만,
   * 그건 부모에게 떠넘긴 암묵 계약입니다. 카드가 스스로 지킵니다.
   */
  useEffect(() => setRejecting(false), [place.id]);

  /*
   * 다음 제출로 넘어가면 고치던 것도 버립니다.
   *
   * 이게 없으면 앞 제출에 적던 이름이 다음 제출의 칸에 남습니다. 그대로
   * 저장하면 남의 장소에 앞사람 이름이 붙는데, 화면 어디에도 그게
   * 이상하다는 표시가 없습니다.
   */
  useEffect(() => {
    setEditing(false);
    setDraft(coreOf(place));
    setErrors({});
    setFailure(null);
    setPin(null);
    setFound(null);
    setFindError(null);
  }, [place]);

  /*
   * 고치기로 들어가면 첫 칸으로, 그만두면 눌렀던 버튼으로 포커스를 옮깁니다.
   *
   * 렌더가 끝난 뒤에 옮깁니다. 누르는 자리에서 바로 부르면 갈 곳이 아직
   * 없습니다 -- 거절 화면에서 이미 같은 함정에 빠진 적이 있습니다.
   *
   * 되돌리는 표시를 거절 쪽과 따로 둡니다. 하나로 쓰면 고치기를 그만둔
   * 뒤에 거절 화면이 열릴 때 엉뚱한 버튼으로 포커스가 갑니다.
   */
  useEffect(() => {
    if (editing) return nameField.current?.focus();
    if (!leavingEdit.current) return;

    leavingEdit.current = false;
    editButton.current?.focus();
  }, [editing]);

  /*
   * 전환할 때 포커스를 옮깁니다.
   *
   * 방금 누른 버튼이 사라지면 포커스가 갈 곳을 잃습니다. 키보드로는 Tab을
   * 처음부터 다시 돌려야 하고, 화면 낭독으로는 화면이 바뀐 사실 자체를
   * 모릅니다. 묶음으로 옮기면 "왜 거절하나요?"가 함께 읽힙니다.
   *
   * 반드시 렌더가 끝난 뒤에 옮깁니다. 누르는 자리에서 바로 focus()를 부르면
   * 돌아갈 버튼이 아직 없어서 아무 일도 안 일어나는데, 그때 React가 DOM
   * 노드를 재사용하는 바람에 방금 누른 "취소"가 그대로 "승인" 버튼이 되고
   * 포커스가 거기 남습니다. 취소한 다음 한 번 더 누르면 승인이 됩니다.
   */
  useEffect(() => {
    if (rejecting) return reasonGroup.current?.focus();
    if (!returning.current) return;

    returning.current = false;
    rejectButton.current?.focus();
  }, [rejecting]);

  const asked = attributesForCategory(attributes, place.categorySlug).map((definition) =>
    describeAttribute(place, definition),
  );
  // 안 채운 속성은 그리지 않습니다. showWhenUnknown은 부모용 규칙입니다.
  // 관리자에게 "엘리베이터 모름"은 판단 재료가 아니라 소음입니다.
  const displays = asked.filter((display) => display.state === 'known');

  const check = checkPostcode(place.address, geocodedAddress);
  const note = CHECK_NOTE[check];

  // 이름과 주소를 함께 넘겨야 같은 이름의 다른 지점으로 가지 않습니다.
  const nameQuery = encodeURIComponent(`${place.name} ${place.address}`);
  const pinQuery = `${place.location.lat},${place.location.lng}`;

  /**
   * 한 칸을 고칩니다. 그 칸의 오류도 함께 지웁니다.
   *
   * 안 지우면 빈 이름으로 저장을 눌러 붉어진 칸이, 이름을 제대로 다시
   * 적은 뒤에도 붉은 채로 남습니다. 다음 저장까지 화면이 계속 틀렸다고
   * 말하는 셈입니다 -- 스크린샷에서 그 상태를 보고 알았습니다.
   */
  const edit = (field: 'name' | 'address' | 'summary', value: string) => {
    setDraft({ ...draft, [field]: value });
    if (errors[field]) setErrors({ ...errors, [field]: undefined });
    setFailure(null);
  };

  const save = async () => {
    if (!onRevise || sending) return;

    /*
     * 보내기 전에 여기서 한 번 봅니다.
     *
     * 서버가 어차피 다시 검사하지만, 왕복 한 번을 기다렸다가 「이름이
     * 필요해요」를 듣는 것과 누르자마자 칸 옆에 뜨는 것은 다릅니다.
     * 같은 함수라 두 답이 어긋날 수 없습니다.
     *
     * 옮기기로 한 자리가 있으면 그것으로 검사합니다. 서비스 범위 밖으로
     * 옮기는 것도 여기서 걸립니다 -- 구글이 찾아준 자리라고 늘 런던 안은
     * 아닙니다.
     */
    const checked = validateCore({ ...draft, location: pin ?? place.location });
    setErrors(checked.fieldErrors);
    if (!checked.value) return;

    setFailure(null);
    const result = await onRevise({
      name: checked.value.name,
      address: checked.value.address,
      summary: checked.value.summary,
      lat: checked.value.location.lat,
      lng: checked.value.location.lng,
    });

    /*
     * 실패하면 고치던 화면에 남습니다.
     *
     * 닫아버리면 방금 적은 것이 사라지고, 화면은 옛 값을 그대로 보여줍니다.
     * 저장된 것처럼 보이는 실패가 가장 나쁩니다.
     */
    if (!result.ok) return setFailure(result.message ?? '고치지 못했어요.');

    setEditing(false);
  };

  /**
   * 적어둔 이름과 주소로 구글에 다시 물어봅니다.
   *
   * 이름만으로는 안 됩니다. 같은 상호가 런던에 여럿인 체인이 흔하고,
   * 그때 이름만 보내면 구글이 아무 지점이나 하나 골라 줍니다. 주소를
   * 함께 보내야 지금 고치는 그 지점이 나옵니다.
   *
   * 찾아준 자리를 그대로 확정하지 않습니다. 등록 폼이 같은 판단을
   * 이미 했습니다 -- 구글이 아는 좌표가 가게 정문이 아닐 수 있습니다.
   */
  const research = async () => {
    if (!findPlace || finding) return;

    setFinding(true);
    setFindError(null);
    setFound(null);

    const result = await findPlace(`${draft.name} ${draft.address}`.trim());

    setFinding(false);
    if (!result.ok) return setFindError(result.message);
    setFound(result.place);
  };

  /*
   * 고치는 화면.
   *
   * 판정 화면과 한 몸에 넣지 않고 통째로 갈아 끼웁니다. 두 화면이 보여줄
   * 것도, 아래 버튼이 하는 일도 겹치지 않아서, 한 덩어리에 조건을 흩어
   * 두면 어느 쪽에서 무엇이 보이는지 아무도 못 셉니다.
   *
   * 「핀 자리」는 남깁니다. 지금 고치는 것이 대개 주소이고, 무엇에 맞춰
   * 고치는지가 화면에 없으면 기억으로 옮겨 적게 됩니다.
   */
  if (editing) {
    return (
      <article className="review-card" aria-labelledby={EDIT_TITLE_ID}>
        <div className="review-card__body">
          <h2 className="review-card__name" id={EDIT_TITLE_ID}>
            고치기
          </h2>

          <Field
            label="장소 이름"
            hint="구글 지도에 있는 영문 이름 그대로예요."
            error={errors.name}
          >
            {(props) => (
              <input
                {...props}
                ref={nameField}
                className="review-card__input"
                value={draft.name}
                onChange={(event) => edit('name', event.target.value)}
              />
            )}
          </Field>

          {/*
            한 줄 칸이 아닙니다.

            런던 주소는 402px 한 줄에 안 들어갑니다. input에 담으면 끝이
            잘려서 안 보이는데, 하필 잘리는 자리가 우편번호입니다 -- 이
            화면에서 고치는 것이 대개 그 우편번호이고, 아래 「핀 자리」와
            대조하는 것도 그것입니다. 확인하러 온 값이 화면 밖에 있는
            칸이 될 뻔했습니다. 픽스처가 아니면 못 봤습니다.
          */}
          <Field label="주소" error={errors.address}>
            {(props) => (
              <textarea
                {...props}
                className="review-card__input review-card__textarea"
                rows={2}
                value={draft.address}
                onChange={(event) => edit('address', event.target.value)}
              />
            )}
          </Field>

          {/*
            대조할 상대. 읽기 전용이라 칸이 아니라 글로 둡니다.

            옮기기로 정한 뒤에는 안 보여줍니다. 그 값은 옛 핀의 주소라,
            새 자리 옆에 나란히 두면 무엇과 무엇을 비교하는 줄인지가
            뒤집힙니다.
          */}
          {geocodedAddress && !pin && (
            <p className="review-card__pin-note">
              <span className="review-card__address-label">핀 자리</span> {geocodedAddress}
            </p>
          )}

          {/*
            핀에 대한 오류.

            칸이 없는 값이라 갈 곳을 따로 만듭니다. 이게 없으면 런던 밖
            자리로 옮긴 채 저장을 눌렀을 때 아무 일도 안 일어납니다 --
            막히긴 하는데 화면은 그 사실을 말하지 않습니다.
          */}
          {errors.location && (
            <p className="review-card__error" role="alert">
              {errors.location}
            </p>
          )}

          {findPlace && (
            <div className="review-card__pin">
              {/*
                옮기기로 정한 뒤.

                아직 저장 전이라는 것을 말로 씁니다. 옮겨졌다고 읽고
                그만두기를 누르면, 고친 줄 알았던 것이 조용히 사라집니다.
              */}
              {pin ? (
                <p className="review-card__moved">
                  저장하면 핀이 여기로 옮겨져요.
                  <span className="review-card__moved-address">{found?.address}</span>
                </p>
              ) : (
                <button
                  type="button"
                  className="review-card__action review-card__research"
                  onClick={research}
                  disabled={finding || sending}
                >
                  {finding ? '찾는 중…' : '이름과 주소로 핀 다시 찾기'}
                </button>
              )}

              {/*
                찾은 결과. 이름을 함께 보여줍니다.

                주소만 보여주면 구글이 엉뚱한 가게를 골랐을 때 그것을
                알아볼 방법이 없습니다. 체인점은 주소가 그럴듯해 보여도
                지점이 다릅니다.
              */}
              {found && !pin && (
                <div className="review-card__found">
                  <p className="review-card__found-name">{found.name}</p>
                  <p className="review-card__found-address">{found.address}</p>
                  <button
                    type="button"
                    className="review-card__action review-card__research"
                    onClick={() => setPin(found.location)}
                    disabled={sending}
                  >
                    이 자리로 핀 옮기기
                  </button>
                </div>
              )}

              {findError && (
                <p className="review-card__error" role="alert">
                  {findError}
                </p>
              )}
            </div>
          )}

          <Field label="추천 이유" error={errors.summary}>
            {(props) => (
              <textarea
                {...props}
                className="review-card__input review-card__textarea review-card__prose"
                rows={5}
                value={draft.summary}
                onChange={(event) => edit('summary', event.target.value)}
              />
            )}
          </Field>

          {failure && (
            <p className="review-card__failure" role="alert">
              {failure}
            </p>
          )}
        </div>

        <div className="review-card__actions">
          <div className="review-card__decisions">
            <button
              type="button"
              className="review-card__action review-card__quit"
              onClick={() => {
                leavingEdit.current = true;
                setEditing(false);
                setDraft(coreOf(place));
                setErrors({});
                setFailure(null);
              }}
              disabled={sending}
            >
              그만두기
            </button>
            {/*
              저장은 승인이 아닙니다. 그래서 승인 버튼과 같은 색을 쓰지
              않습니다 -- 같은 자리에 같은 색으로 두면, 고치고 나서 한 번
              더 봐야 한다는 사실이 화면에서 사라집니다.
            */}
            <button
              type="button"
              className="review-card__action review-card__save"
              onClick={save}
              disabled={sending}
            >
              {sending ? '보내는 중…' : '저장'}
            </button>
          </div>
        </div>
      </article>
    );
  }

  // 카드 이름은 제목을 가리킵니다. aria-label로 같은 문자열을 또 쓰면
  // 화면 낭독에서 이름이 두 번 읽힙니다.
  return (
    <article className="review-card" aria-labelledby={NAME_ID}>
      <div className="review-card__body">
        {/* 영문 원본입니다. 한글로 적혀 왔으면 여기서 바로 보입니다. */}
        <h2 className="review-card__name" id={NAME_ID}>
          {place.name}
        </h2>
        <p className="review-card__meta">
          {category?.label ?? place.categorySlug} ·{' '}
          {/* "2시간 전"은 보는 시점에 따라 달라지는 값이라 절대 시각을 남깁니다. */}
          <time dateTime={place.createdAt}>{relativeTime(place.createdAt, now)}</time>
        </p>

        {/*
          지도에 핀을 찍어 보여주는 것만으로는 부족합니다. 런던 지도를 폰으로
          보면 대부분 정답처럼 보입니다. 적은 주소와 핀 자리를 나란히 두면
          우편번호 두 글자만 봐도 어긋난 게 드러납니다.
        */}
        <dl className="review-card__addresses">
          <div className="review-card__address-row">
            <dt className="review-card__address-label">적은 주소</dt>
            <dd className="review-card__address-value">{place.address}</dd>
          </div>
          {geocodedAddress && (
            <div
              className="review-card__address-row"
              data-mismatch={check === 'mismatch' ? 'true' : undefined}
            >
              <dt className="review-card__address-label">핀 자리</dt>
              <dd
                className="review-card__address-value"
                aria-describedby={note ? NOTE_ID : undefined}
              >
                {geocodedAddress}
                {/*
                  색만으로는 이 줄이 문제라는 걸 말할 수 없습니다. 칠한 색과
                  상자 바탕의 휘도 차가 1.02:1이라 햇빛 아래에서도, 흑백에서도,
                  화면 낭독에서도 사라집니다. 글자가 대신 말합니다.
                */}
                {check === 'mismatch' && <span className="review-card__badge">확인 필요</span>}
              </dd>
            </div>
          )}
        </dl>

        {/*
          대조하지 못한 것과 대조해서 통과한 것이 화면에서 같아 보이면
          안 됩니다. 관리자는 침묵을 "기계가 확인했다"로 읽습니다.
        */}
        {note && (
          <p className="review-card__warning" id={NOTE_ID}>
            {note}
          </p>
        )}

        {/*
          자르지 않습니다. 광고인지 아닌지, 근거가 되는 글인지 아닌지는
          끝까지 읽어야 알 수 있고, 그게 이 카드의 존재 이유입니다.
        */}
        <p className="review-card__summary">{place.summary}</p>

        {/*
          분모를 함께 보여줍니다. 속성 0개는 예외가 아니라 흔한 정상 경로인데
          (폼이 "채운 것이 없어요, 이대로 보내도 괜찮아요"라고 명시적으로
          허용합니다), 그때 아무것도 안 그리면 판단 재료가 사라지는 방식으로
          표현됩니다. 거절 사유 중 하나가 "정보가 부족함"인데 말입니다.

          7개 중 1개와 3개 중 3개를 구분하게 되면 그 판정이 감이 아니라
          판단이 됩니다.
        */}
        {asked.length > 0 && (
          <p className="review-card__count">
            시설 정보 {asked.length}개 중 {displays.length}개
          </p>
        )}

        {displays.length > 0 && (
          <ul className="review-card__attributes">
            {displays.map((item) => (
              <li
                key={item.key}
                className="review-card__attribute"
                data-tone={item.tone}
                /*
                  여러 개를 나열하거나 자유롭게 쓴 값은 알약에 담기지 않습니다.
                  "적합 연령"을 넷 다 고르면 390px에서 세 줄짜리 알약이 됩니다.
                  describeAttribute가 이 힌트를 이미 계산해 주고 있었습니다.
                */
                data-span={item.span}
              >
                {item.span === 'full' ? (
                  <>
                    <span className="review-card__attribute-label">{item.label}</span>
                    <span className="review-card__attribute-value">{item.value}</span>
                  </>
                ) : (
                  item.headline
                )}
              </li>
            ))}
          </ul>
        )}

        {/*
          두 개인 이유가 있습니다. 이 카드는 서로 다른 두 질문에 답해야 합니다.

          "이 가게가 실제로 있나" — 이름으로 찾습니다. 영업 여부와 리뷰까지
          한 번에 봅니다.

          "제출자가 찍은 핀이 거기 맞나" — 좌표로 엽니다. 이름 검색은 이걸
          영영 답하지 못합니다. 게다가 제출 폼이 우편번호만 적어도 된다고
          안내하기 때문에, 이름과 우편번호가 다른 동네를 가리키는 바로 그
          상황에서 이름 검색은 엉뚱한 곳을 엽니다. 경고가 뜬 카드에서 확인
          도구가 가장 못 쓰게 되는 셈이었습니다.
        */}
        <div className="review-card__links">
          <a
            className="review-card__external"
            href={`https://www.google.com/maps/search/?api=1&query=${nameQuery}`}
            target="_blank"
            rel="noopener noreferrer"
          >
            이 가게 찾기
            <span className="visually-hidden">(새 창에서 열림)</span>
          </a>
          <a
            className="review-card__external"
            href={`https://www.google.com/maps/search/?api=1&query=${pinQuery}`}
            target="_blank"
            rel="noopener noreferrer"
          >
            핀 자리 열기
            <span className="visually-hidden">(새 창에서 열림)</span>
          </a>
          {/*
            확인 도구 옆에 둡니다. 아래 판정 줄에 넣지 않는 이유가 둘입니다.
            402px에서 버튼 넷은 글자가 줄바꿈되고, 무엇보다 고치기는 판정이
            아닙니다. 엄지가 닿는 자리는 승인·거절·나중에 셋의 것입니다.

            그리고 이 순서가 실제 순서입니다 -- 가게를 찾아보고, 핀을 열어
            보고, 어긋난 것을 발견하면 그때 고칩니다.
          */}
          {onRevise && (
            <button
              type="button"
              className="review-card__external review-card__edit"
              onClick={() => setEditing(true)}
              ref={editButton}
              disabled={sending}
            >
              고치기
            </button>
          )}
        </div>
      </div>

      {/*
        하단 고정입니다. 소파에서 한 손으로 훑는 상황이라 엄지가 닿아야 합니다.
      */}
      <div className="review-card__actions">
        {rejecting ? (
          <div
            className="review-card__reasons"
            role="group"
            aria-labelledby={REASON_LABEL_ID}
            ref={reasonGroup}
            tabIndex={-1}
          >
            {/* 눈에도 보이는 라벨입니다. 알약 셋이 예고 없이 나타나면 무엇을
                고르라는 건지 화면이 말해주지 않습니다. */}
            <p className="review-card__reason-label" id={REASON_LABEL_ID}>
              왜 거절하나요?
            </p>
            <div className="review-card__reason-row">
              {REJECT_REASONS.map(({ code, label }) => (
                <button
                  key={code}
                  type="button"
                  className="review-card__action review-card__reason"
                  onClick={() => onReject(code)}
                  disabled={sending}
                >
                  {label}
                </button>
              ))}
            </div>
            {/*
              취소를 맨 아래 전폭으로 둡니다.
              바로 앞 화면에서 이 자리는 "승인"이었습니다. 소파에서 위치
              기억으로 누르는 상황이라, 거절을 잘못 누른 걸 못 본 채 습관대로
              여기를 누르면 그 한 번이 거절 확정이 됩니다. 그 자리에 탈출구를
              두면 잘못 누른 결과가 "취소"입니다.
            */}
            <button
              type="button"
              className="review-card__action review-card__cancel"
              onClick={() => {
                returning.current = true;
                setRejecting(false);
              }}
              disabled={sending}
            >
              취소
            </button>
          </div>
        ) : (
          <div className="review-card__decisions">
            {/*
              확인 대화상자를 쓰지 않습니다. 소파에서 다섯 건을 훑는데 매번
              "정말요?"가 뜨면 세 번째부터는 아무도 안 읽습니다. 그러면 오탭은
              그대로 두면서 탭 수만 두 배가 됩니다.

              대신 파괴적인 쪽에만 마찰이 생깁니다. 승인은 한 번, 거절은
              사유를 고르는 두 번입니다.
            */}
            <button
              type="button"
              className="review-card__action review-card__reject"
              onClick={() => setRejecting(true)}
              ref={rejectButton}
              disabled={sending}
            >
              거절
            </button>
            {/*
              판단이 안 서는 건이 반드시 나옵니다. "이 가게 처음 듣는데
              검색해봐야겠다" 같은. 승인과 거절만 있으면 그때 잘못된 판단을
              강요당합니다.
            */}
            <button
              type="button"
              className="review-card__action review-card__skip"
              onClick={onSkip}
              disabled={sending}
            >
              나중에
            </button>
            <button
              type="button"
              className="review-card__action review-card__approve"
              onClick={onApprove}
              disabled={sending}
            >
              {sending ? '보내는 중…' : '승인'}
            </button>
          </div>
        )}
      </div>
    </article>
  );
}

/** 영국 우편번호. 앞 구역(outward)만 따로 잡습니다. */
const POSTCODE = /\b([A-Z]{1,2}\d[A-Z\d]?)\s+\d[A-Z]{2}\b/i;

/**
 * 적은 주소와 핀 자리의 우편번호 앞 구역을 대조한 결과.
 *
 * 네 갈래를 구분하는 것이 핵심입니다. 예전에는 "다르다"와 "다르지 않다" 둘로만
 * 나눴는데, 그러면 대조에 실패한 경우가 통과한 경우와 화면에서 똑같아집니다.
 * 관리자는 그 침묵을 "기계가 확인해서 통과시켰다"로 읽습니다.
 *
 * 자동으로 거르지는 않습니다. 큰 건물은 입구마다 우편번호가 다르기도 해서,
 * 다르다는 사실이 곧 틀렸다는 뜻은 아닙니다. 판단은 사람이 합니다.
 */
type PostcodeCheck = 'match' | 'mismatch' | 'unreadable' | 'missing';

function checkPostcode(written: string, geocoded: string | undefined): PostcodeCheck {
  if (!geocoded) return 'missing';

  const a = outwardCode(written);
  const b = outwardCode(geocoded);
  if (!a || !b) return 'unreadable';

  return a === b ? 'match' : 'mismatch';
}

/** 대조가 통과했을 때만 아무 말도 하지 않습니다. */
const CHECK_NOTE: Partial<Record<PostcodeCheck, string>> = {
  missing: '핀 자리를 아직 대조하지 못했어요. 지도에서 직접 확인해주세요.',
  unreadable: '우편번호를 읽지 못해 대조하지 못했어요. 지도에서 직접 확인해주세요.',
  mismatch: '우편번호 앞자리가 서로 달라요. 핀이 맞는 자리인지 확인해주세요.',
};

const NOTE_ID = 'review-card-postcode-note';
const NAME_ID = 'review-card-name';
const EDIT_TITLE_ID = 'review-card-edit-title';

/** 고치기 시작점. 원본에서 고칠 수 있는 것만 뜹니다. */
function coreOf(place: Place) {
  return { name: place.name, address: place.address, summary: place.summary };
}

/**
 * 라벨·안내·오류를 한 칸에 묶습니다.
 *
 * 세 칸이 같은 규칙을 따라야 해서 함수로 뗐습니다. 하나씩 손으로 이으면
 * 언젠가 한 칸만 aria-describedby가 빠지고, 그 칸은 화면 낭독에서 오류가
 * 안 읽힙니다 -- 눈으로 보면 붉은 글씨가 멀쩡히 있어서 아무도 모릅니다.
 */
function Field({
  label,
  hint,
  error,
  children,
}: {
  label: string;
  hint?: string;
  error?: string;
  children: (props: {
    id: string;
    'aria-invalid': boolean | undefined;
    'aria-describedby': string | undefined;
  }) => ReactNode;
}) {
  const id = useId();
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  // 안내와 오류가 둘 다 있으면 둘 다 읽힙니다. 오류만 읽으면 무엇이
  // 옳은 모양인지는 안 들립니다.
  const described = [hint ? hintId : null, error ? errorId : null].filter(Boolean).join(' ');

  return (
    <div className="review-card__field">
      <label className="review-card__label" htmlFor={id}>
        {label}
      </label>
      {hint && (
        <p className="review-card__hint" id={hintId}>
          {hint}
        </p>
      )}
      {children({
        id,
        'aria-invalid': error ? true : undefined,
        'aria-describedby': described || undefined,
      })}
      {error && (
        <p className="review-card__error" id={errorId}>
          {error}
        </p>
      )}
    </div>
  );
}

function outwardCode(address: string): string | null {
  const match = POSTCODE.exec(address);
  return match ? match[1].toUpperCase() : null;
}

/**
 * 얼마나 기다렸는지.
 *
 * 절대 시각으로 적으면 관리자가 머릿속으로 뺄셈을 해야 합니다. 완료 화면이
 * 제출자에게 "보통 하루 안에요"라고 약속했으니, 그 약속을 지키고 있는지가
 * 한눈에 보여야 합니다.
 */
function relativeTime(iso: string, now: Date): string {
  const minutes = Math.floor((now.getTime() - new Date(iso).getTime()) / 60000);
  if (!Number.isFinite(minutes) || minutes < 1) return '방금';
  if (minutes < 60) return `${minutes}분 전`;

  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}시간 전`;

  return `${Math.floor(hours / 24)}일 전`;
}
