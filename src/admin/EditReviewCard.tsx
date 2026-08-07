import { useEffect, useMemo, useRef, useState } from 'react';
import { readAnswer } from '../places/describeAttribute';
import { distanceKm } from '../shared/distance';
import { sameValue } from '../shared/placeEdit';
import type { QueuedEdit } from '../shared/placeEditRow';
import type { AttributeDefinition, Category } from '../shared/taxonomy';
import './EditReviewCard.css';

/**
 * 정정 제안 한 건을 판정하는 카드.
 *
 * 장소·후기 카드와 판정할 것이 또 다릅니다. 장소는 "실재하나", 후기는
 * "광고인가"를 묻지만, 정정은 **"이 값이 지금 맞나"** 하나입니다. 그래서
 * 필요한 것은 글도 사진도 아니고 세 값을 나란히 놓은 표입니다.
 *
 *   본 값     제안한 사람이 화면에서 본 것
 *   바꾸자    그 사람이 고른 것
 *   지금 값   장소에 실제로 들어 있는 것
 *
 * 앞의 둘만 보여주면 그 사이에 값이 바뀐 것을 알아볼 수 없습니다.
 *
 * 액션 바는 앞의 두 카드와 완전히 같은 자리, 같은 순서입니다. 위치 기억으로
 * 누르는 근육이라 카드 종류마다 세 번째 자리가 다른 뜻이면 사고가 납니다.
 */

/** 정정 전용입니다. 사진이 없어 person이 없고, 그새 바뀐 경우가 따로 있습니다. */
export type EditRejectNote = 'spam' | 'wrong' | 'stale';

const REJECT_REASONS: { code: EditRejectNote; label: string }[] = [
  { code: 'spam', label: '광고·스팸' },
  { code: 'wrong', label: '사실과 달라요' },
  // 제안 전체가 이미 낡은 경우입니다. 줄 하나가 아니라 카드째 낡았을 때 씁니다.
  { code: 'stale', label: '그새 다 바뀌었어요' },
];

/** 표 한 줄. 어느 속성이 어떻게 바뀌는가. */
interface Row {
  key: string;
  label: string;
  /** 제안한 사람이 본 값. 비어 있었으면 '모름'입니다. */
  from: string;
  to: string;
  /**
   * 그새 값이 바뀌었는지.
   *
   * 이 줄은 승인해도 반영되지 않습니다 -- applyAttributeChanges가 본 값과
   * 지금 값이 다른 줄을 건너뜁니다. 고를 수 있는 것처럼 그리면 관리자가
   * 반영된 줄 알고 넘어갑니다.
   */
  stale: boolean;
  /** 지금 장소에 들어 있는 값. stale일 때만 씁니다. */
  now: string;
}

const UNKNOWN = '모름';

export interface EditReviewCardProps {
  edit: QueuedEdit;
  categories: Category[];
  attributes: AttributeDefinition[];
  sending?: boolean;
  /** 반영할 속성 키와, 분류 변경·핀 이동을 함께 반영할지. */
  onApprove: (applyKeys: string[], applyCategory: boolean, applyLocation: boolean) => void;
  onReject: (reason: EditRejectNote) => void;
  onSkip: () => void;
}

export function EditReviewCard({
  edit,
  categories,
  attributes,
  sending = false,
  onApprove,
  onReject,
  onSkip,
}: EditReviewCardProps) {
  const nameId = `edit-name-${edit.id}`;
  const reasonLabelId = `edit-reason-${edit.id}`;

  const [rejecting, setRejecting] = useState(false);
  /** 뺀 줄의 키. 기본은 전부 반영입니다. */
  const [dropped, setDropped] = useState<Set<string>>(new Set());
  const [dropCategory, setDropCategory] = useState(false);
  const [dropLocation, setDropLocation] = useState(false);

  const rejectButton = useRef<HTMLButtonElement>(null);
  const reasonGroup = useRef<HTMLDivElement>(null);
  /** 취소로 접었을 때만 포커스를 되돌립니다. 첫 렌더에서 뺏으면 안 됩니다. */
  const returning = useRef(false);

  /*
   * 다음 건으로 넘어가면 사유 화면을 접고 뺀 줄도 잊습니다.
   *
   * 이게 없으면 앞 카드에서 뺀 속성 키가 남아, 다음 제안이 같은 속성을
   * 고치려 할 때 조용히 함께 빠집니다.
   */
  useEffect(() => {
    setRejecting(false);
    setDropLocation(false);
    setDropped(new Set());
    setDropCategory(false);
  }, [edit.id]);

  useEffect(() => {
    if (rejecting) return reasonGroup.current?.focus();
    if (!returning.current) return;

    returning.current = false;
    rejectButton.current?.focus();
  }, [rejecting]);

  const rows = useMemo(
    () => buildRows(edit, attributes),
    [edit, attributes],
  );

  const toggle = (key: string) =>
    setDropped((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  // 낡은 줄은 애초에 반영되지 않으므로 보낼 목록에 넣지 않습니다.
  const applyKeys = rows
    .filter((row) => !row.stale && !dropped.has(row.key))
    .map((row) => row.key);
  const applyCategory = edit.newCategorySlug !== undefined && !dropCategory;
  const applyLocation = edit.location !== undefined && !dropLocation;

  /*
   * 얼마나 옮기자는 건지.
   *
   * 좌표 두 쌍을 나란히 적어봐야 관리자는 그 차이를 못 읽습니다. 거리가
   * 판단 재료입니다 -- 50m는 입구를 맞추는 정정이고, 3km는 다른 장소이거나
   * 장난입니다. 지금 자리를 모르면(오래된 조회) 거리도 못 잽니다.
   */
  const moveMeters =
    edit.location && edit.place.location
      ? Math.round(distanceKm(edit.place.location, edit.location) * 1000)
      : null;

  const categoryStale =
    edit.newCategorySlug !== undefined && edit.newCategorySlug === edit.place.categorySlug;

  return (
    <article className="review-card edit-card" aria-labelledby={nameId}>
      <div className="review-card__body">
        <p className="review-card__meta">
          <time dateTime={edit.createdAt}>{edit.createdAt.slice(0, 10)}</time>
        </p>
        <h2 className="review-card__name" id={nameId}>
          {edit.place.name ?? edit.placeId}
        </h2>

        {edit.confirmed && (
          /*
           * "가봤는데 다 맞아요".
           *
           * 표가 비어 있는 카드라, 이 줄이 없으면 관리자는 왜 이게 줄에
           * 섰는지 알 수 없습니다. 판정할 것은 하나입니다 -- 이 사람 말을
           * 믿고 확인한 날짜를 오늘로 옮길 것인가.
           */
          <p className="edit-card__confirmed">
            가봤는데 지금 내용이 다 맞다고 해요.
            <br />
            승인하면 확인한 날짜만 오늘로 새로 고쳐져요.
          </p>
        )}

        {edit.closed && (
          /*
           * 폐업 신고는 맨 위입니다. 속성 몇 칸 고치는 것과 무게가 다릅니다 --
           * 승인하면 지도에서 내려갑니다. 표 아래에 묻어두면 스크롤하다
           * 놓칩니다.
           */
          <p className="edit-card__closed">문을 닫았다는 신고예요.</p>
        )}

        {edit.note && (
          <>
            <p className="edit-card__label">보낸 사람 메모</p>
            <p className="edit-card__note">{edit.note}</p>
          </>
        )}

        {/*
          핀 이동.
          
          분류 아래에 둡니다. 분류는 자주 오는 제안이고 이건 드물게 오지만
          훨씬 무겁습니다 -- 승인하면 지도 위 장소가 실제로 자리를 옮깁니다.
          그래서 거리를 함께 적습니다. 좌표 두 쌍만으로는 이게 입구를 맞추는
          정정인지 다른 장소로 끌고 가는 것인지 알 수 없습니다.
        */}
        {edit.location && (
          <>
            <p className="edit-card__label">핀 자리</p>
            <div className="edit-card__row" data-dropped={dropLocation || undefined}>
              <div className="edit-card__change">
                <span className="edit-card__will">
                  {moveMeters === null
                    ? '옮기자는 제안이에요'
                    : `여기서 ${moveMeters.toLocaleString('ko-KR')}m 옮겨요`}
                </span>
              </div>
              <button
                type="button"
                className="edit-card__drop"
                onClick={() => setDropLocation((out) => !out)}
                aria-pressed={dropLocation}
                disabled={sending}
              >
                {dropLocation ? '다시 넣기' : '이 줄 빼기'}
              </button>
            </div>
          </>
        )}

        {edit.newCategorySlug !== undefined && (
          <>
            <p className="edit-card__label">분류</p>
            <div className="edit-card__row" data-dropped={dropCategory || undefined}>
              <div className="edit-card__change">
                <span className="edit-card__was">{label(categories, edit.place.categorySlug)}</span>
                <span className="edit-card__arrow" aria-hidden="true">
                  →
                </span>
                <span className="edit-card__will">{label(categories, edit.newCategorySlug)}</span>
              </div>
              {categoryStale ? (
                // 그새 누가 같은 분류로 바꿔놓은 경우입니다. 반영할 것이 없습니다.
                <p className="edit-card__stale">이미 이 분류예요. 반영할 게 없어요.</p>
              ) : (
                <button
                  type="button"
                  className="edit-card__drop"
                  onClick={() => setDropCategory((out) => !out)}
                  aria-pressed={dropCategory}
                  disabled={sending}
                >
                  {dropCategory ? '다시 넣기' : '이 줄 빼기'}
                </button>
              )}
            </div>
          </>
        )}

        {rows.length > 0 && <p className="edit-card__label">시설 정보</p>}

        {rows.map((row) => (
          <div
            key={row.key}
            className="edit-card__row"
            data-dropped={(row.stale || dropped.has(row.key)) || undefined}
          >
            <p className="edit-card__key">{row.label}</p>
            <div className="edit-card__change">
              <span className="edit-card__was">{row.from}</span>
              <span className="edit-card__arrow" aria-hidden="true">
                →
              </span>
              <span className="edit-card__will">{row.to}</span>
            </div>

            {row.stale ? (
              /*
               * 빼기 버튼을 두지 않습니다. 고를 수 있는 것처럼 그리면
               * 관리자가 이 줄이 반영된 줄 알고 넘어갑니다. 실제로는
               * applyAttributeChanges가 건너뜁니다.
               */
              <p className="edit-card__stale">
                그새 <b>{row.now}</b>(으)로 바뀌었어요. 이 줄은 반영되지 않아요.
              </p>
            ) : (
              <button
                type="button"
                className="edit-card__drop"
                onClick={() => toggle(row.key)}
                aria-pressed={dropped.has(row.key)}
                disabled={sending}
              >
                {dropped.has(row.key) ? '다시 넣기' : '이 줄 빼기'}
              </button>
            )}
          </div>
        ))}

        {/*
          무엇이 반영되는지 숫자로 말합니다. 표가 길어지면 흐릿해진 줄만으로는
          승인을 누르는 순간 무엇이 바뀌는지 확신할 수 없습니다.
        */}
        <p className="edit-card__summary">
          {applyKeys.length === 0 && !applyCategory && !applyLocation
            ? // 바꾸는 것이 없어도 승인은 확인한 날짜를 새로 고칩니다.
              // "아무것도 안 바뀐다"고 하면 눌러도 소용없는 줄 압니다.
              '승인하면 확인한 날짜가 오늘로 새로 고쳐져요.'
            : `승인하면 ${
                applyKeys.length + (applyCategory ? 1 : 0) + (applyLocation ? 1 : 0)
              }줄이 반영되고, 확인한 날짜도 새로 고쳐져요.`}
        </p>
      </div>

      <div className="review-card__actions">
        {rejecting ? (
          <div
            className="review-card__reasons"
            role="group"
            aria-labelledby={reasonLabelId}
            ref={reasonGroup}
            tabIndex={-1}
          >
            <p className="review-card__reason-label" id={reasonLabelId}>
              왜 거절하나요?
            </p>
            <div className="review-card__reason-row">
              {REJECT_REASONS.map(({ code, label: text }) => (
                <button
                  key={code}
                  type="button"
                  className="review-card__action review-card__reason"
                  onClick={() => onReject(code)}
                  disabled={sending}
                >
                  {text}
                </button>
              ))}
            </div>
            {/*
              취소가 맨 아래 전폭입니다. 바로 앞 화면에서 이 자리는 "승인"이라,
              거절을 잘못 누른 걸 못 본 채 습관대로 여기를 누르면 그 한 번이
              거절 확정이 됩니다.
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
            <button
              type="button"
              ref={rejectButton}
              className="review-card__action review-card__reject"
              onClick={() => setRejecting(true)}
              disabled={sending}
            >
              거절
            </button>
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
              onClick={() => onApprove(applyKeys, applyCategory, applyLocation)}
              disabled={sending}
            >
              승인
            </button>
          </div>
        )}
      </div>
    </article>
  );
}

/**
 * 제안을 표로 폅니다.
 *
 * 정의를 못 찾은 속성은 줄을 만들지 않습니다. 운영 중에 정의가 빠지면
 * 생기는 일인데, 키만 그려봐야 관리자가 판정할 수 없습니다. 반영도 안
 * 됩니다 -- validateAttributes가 이미 거른 값이니까요.
 */
function buildRows(edit: QueuedEdit, attributes: AttributeDefinition[]): Row[] {
  const byKey = new Map(attributes.map((definition) => [definition.key, definition]));
  const rows: Row[] = [];

  for (const [key, change] of Object.entries(edit.changes)) {
    const definition = byKey.get(key);
    if (!definition) continue;

    const now = edit.place.attributes[key] ?? null;

    rows.push({
      key,
      label: definition.label,
      from: show(change.from, definition),
      to: show(change.to, definition),
      // applyAttributeChanges가 쓰는 것과 똑같은 비교입니다. 두 벌로 두면
      // 화면이 "반영됨"이라고 한 줄이 실제로는 건너뛰어집니다.
      stale: !sameValue(now, change.from),
      now: show(now, definition),
    });
  }

  return rows;
}

/** 값 하나를 지도 시트와 똑같은 말로 그립니다. */
function show(raw: unknown, definition: AttributeDefinition): string {
  if (raw === null) return UNKNOWN;
  return readAnswer(raw, definition)?.value ?? UNKNOWN;
}

/** 분류 이름. 운영 중에 내려간 분류면 slug라도 보여줍니다. */
function label(categories: Category[], slug: string): string {
  return categories.find((category) => category.slug === slug)?.label ?? slug;
}
