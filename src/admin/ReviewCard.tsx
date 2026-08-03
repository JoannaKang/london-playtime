import { useEffect, useRef, useState } from 'react';
import { describeAttribute } from '../places/describeAttribute';
import { attributesForCategory } from '../shared/attributesForCategory';
import type { Place } from '../shared/place';
import type { AttributeDefinition, Category } from '../shared/taxonomy';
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

/**
 * 거절 사유.
 *
 * 카테고리·속성과 달리 이건 DB 정의 문서로 관리하지 않습니다. 사용자에게
 * 보이는 분류가 아니라 관리자 한 명이 자기 기억을 위해 남기는 메모라서,
 * 운영 중에 바뀔 이유가 없습니다.
 */
export type RejectReason = 'spam' | 'duplicate' | 'thin';

/** 화면에 보이는 라벨과 묶음의 접근성 이름이 같은 문자열이어야 합니다. */
const REASON_LABEL_ID = 'review-card-reason-label';

const REJECT_REASONS: { code: RejectReason; label: string }[] = [
  { code: 'spam', label: '광고·스팸' },
  // 셋 중 유일하게 데이터입니다. 같은 곳이 세 번 들어왔다는 건 인기 신호입니다.
  { code: 'duplicate', label: '이미 있는 곳' },
  // 나중에 관리자가 직접 채워 살릴 후보가 됩니다.
  { code: 'thin', label: '정보가 부족함' },
];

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
  onReject: (reason: RejectReason) => void;
  /** 판단이 안 서는 건. DB를 건드리지 않고 줄 뒤로 보냅니다. */
  onSkip: () => void;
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
  sending = false,
  now = new Date(),
}: ReviewCardProps) {
  const [rejecting, setRejecting] = useState(false);
  const rejectButton = useRef<HTMLButtonElement>(null);
  const reasonGroup = useRef<HTMLDivElement>(null);
  /** 취소로 접었을 때만 포커스를 되돌립니다. 첫 렌더에서 뺏으면 안 됩니다. */
  const returning = useRef(false);

  /*
   * 다음 제출로 넘어가면 사유 화면을 접습니다.
   *
   * 이게 없으면 사유 화면이 뜬 채로 다음 카드가 들어오고, 그러면 새 제출을
   * 보지도 않고 거절할 수 있습니다. 부모가 key를 주면 풀리는 문제지만,
   * 그건 부모에게 떠넘긴 암묵 계약입니다. 카드가 스스로 지킵니다.
   */
  useEffect(() => setRejecting(false), [place.id]);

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

  const displays = attributesForCategory(attributes, place.categorySlug)
    .map((definition) => describeAttribute(place, definition))
    // 안 채운 속성은 그리지 않습니다. showWhenUnknown은 부모용 규칙입니다.
    // 관리자에게 "엘리베이터 모름"은 판단 재료가 아니라 소음입니다.
    .filter((display) => display.state === 'known');

  // 이름과 주소를 함께 넘겨야 같은 이름의 다른 지점으로 가지 않습니다.
  const query = encodeURIComponent(`${place.name} ${place.address}`);
  const mismatch = postcodeMismatch(place.address, geocodedAddress);

  return (
    <article className="review-card" aria-label={place.name}>
      <div className="review-card__body">
        {/* 영문 원본입니다. 한글로 적혀 왔으면 여기서 바로 보입니다. */}
        <h2 className="review-card__name">{place.name}</h2>
        <p className="review-card__meta">
          {category?.label ?? place.categorySlug} · {relativeTime(place.createdAt, now)}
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
            <div className="review-card__address-row" data-mismatch={mismatch ? 'true' : undefined}>
              <dt className="review-card__address-label">핀 자리</dt>
              <dd className="review-card__address-value">{geocodedAddress}</dd>
            </div>
          )}
        </dl>

        {mismatch && (
          <p className="review-card__warning">
            우편번호 앞자리가 서로 달라요. 핀이 맞는 자리인지 확인해주세요.
          </p>
        )}

        {/*
          자르지 않습니다. 광고인지 아닌지, 근거가 되는 글인지 아닌지는
          끝까지 읽어야 알 수 있고, 그게 이 카드의 존재 이유입니다.
        */}
        <p className="review-card__summary">{place.summary}</p>

        {displays.length > 0 && (
          <ul className="review-card__attributes">
            {displays.map((item) => (
              <li key={item.key} className="review-card__attribute" data-tone={item.tone}>
                {item.headline}
              </li>
            ))}
          </ul>
        )}

        {/*
          어떤 자동 검사도 "여기가 진짜 그 가게인가"를 대신하지 못합니다.
          애매하면 관리자는 실제 지도를 봅니다. 영업 여부와 정문 위치까지
          이 링크 하나로 확인합니다.
        */}
        <a
          className="review-card__external"
          href={`https://www.google.com/maps/search/?api=1&query=${query}`}
          target="_blank"
          rel="noopener noreferrer"
        >
          구글 지도에서 열기
        </a>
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
 * 적은 주소와 핀 자리의 우편번호 앞 구역이 서로 다른지.
 *
 * 자동으로 거르지 않고 눈에 띄게만 둡니다. 큰 건물은 입구마다 우편번호가
 * 다르기도 해서, 다르다는 사실이 곧 틀렸다는 뜻은 아닙니다. 판단은 사람이
 * 합니다.
 */
function postcodeMismatch(written: string, geocoded: string | undefined): boolean {
  if (!geocoded) return false;

  const a = outwardCode(written);
  const b = outwardCode(geocoded);
  // 둘 중 하나라도 못 읽으면 아무 말도 하지 않습니다. 근거 없는 경고를
  // 한 번 띄우면 다음부터는 진짜 경고도 안 읽힙니다.
  if (!a || !b) return false;

  return a !== b;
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
