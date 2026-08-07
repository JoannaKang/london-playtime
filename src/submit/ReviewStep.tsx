import { attributesForCategory } from '../shared/attributesForCategory';
import { CURRENT_PLACE_SCHEMA_VERSION, type Place } from '../shared/place';
import type { PlaceDraft } from '../shared/placeDraft';
import type { AttributeDefinition, Category } from '../shared/taxonomy';
import { describeAttribute } from '../places/describeAttribute';
import './ReviewStep.css';

/**
 * 보내기 전에 적은 것을 다시 보여줍니다.
 *
 * 고치는 칸을 여기 또 만들지 않습니다. 같은 입력 칸을 두 벌로 두면 한쪽을
 * 고칠 때 다른 쪽이 어긋나고, 앞 단계에 붙여둔 안내와 검증도 따라오지
 * 않습니다. 대신 항목마다 "고치기"를 두고 그 단계로 돌려보냅니다.
 *
 * 값을 보여줄 때는 조회 화면과 같은 함수(describeAttribute)를 씁니다.
 * 여기서 따로 문장을 만들면, 승인 뒤 지도에서 보게 될 모습과 지금 보는
 * 모습이 달라집니다. 확인 화면이 확인해주지 못하는 셈이 됩니다.
 */

export type ReviewTarget = 'basics' | 'attributes';

export interface ReviewStepProps {
  draft: PlaceDraft;
  categories: Category[];
  definitions: AttributeDefinition[];
  /** 고치기를 누르면 그 단계로 돌려보냅니다. */
  onEdit: (target: ReviewTarget) => void;
}

export function ReviewStep({ draft, categories, definitions, onEdit }: ReviewStepProps) {
  const category = categories.find((item) => item.slug === draft.categorySlug);
  const answered = answeredAttributes(draft, definitions);

  return (
    <section className="review-step">
      <h2 className="review-step__title">이대로 보낼까요?</h2>
      <p className="review-step__guide">고칠 것이 있으면 눌러서 돌아갈 수 있어요.</p>

      <Row label="장소" onEdit={() => onEdit('basics')}>
        <strong className="review-step__name">{draft.name}</strong>
        {/* 정의가 내려갔으면 코드값이라도 보여줍니다. 빈칸보다는 낫습니다. */}
        <span className="review-step__category">{category?.label ?? draft.categorySlug}</span>
      </Row>

      <Row label="왜 좋았나요" onEdit={() => onEdit('basics')}>
        <p className="review-step__summary">{draft.summary}</p>
      </Row>

      {/*
        적었을 때만 보여줍니다. 안 적은 사람에게 "링크: 없음"을 보여주면
        빠뜨린 것처럼 읽힙니다. 선택 항목은 비어 있는 것이 정상입니다.
      */}
      {draft.link.trim() !== '' && (
        <Row label="링크" onEdit={() => onEdit('basics')}>
          {/* 붙여넣은 주소가 그대로인지 눈으로 봐야 하므로 줄이지 않습니다. */}
          <p className="review-step__link">{draft.link.trim()}</p>
        </Row>
      )}

      <Row label="위치" onEdit={() => onEdit('basics')}>
        <p className="review-step__address">{draft.address}</p>
        {/*
          좌표를 적어두던 자리입니다. "51.52960, -0.05530"이었습니다.
          
          런던 부모가 그 숫자로 검증할 수 있는 것이 없습니다. 실제로 이
          화면의 픽스처가 주소와 5.3km 어긋난 좌표를 몇 세션 동안 싣고
          있었는데 아무도 눈치채지 못했습니다 -- 보내기 직전 마지막 관문이
          사실상 비어 있었다는 뜻입니다.
          
          대신 주소가 어디서 왔는지를 말합니다. 구글이 찾아준 값이면 핀과
          함께 한 번에 온 것이라 둘이 어긋날 수 없고, 직접 적은 값이면
          어긋날 수 있어서 지도를 한 번 봐야 합니다. 사람이 실제로 할 수
          있는 확인은 이쪽입니다.
        */}
        {draft.location ? (
          <p className="review-step__source">
            {draft.addressFromSearch
              ? '구글에서 찾은 주소예요.'
              : '직접 적은 주소예요. 핀이 그 자리인지 지도에서 한 번 봐주세요.'}
          </p>
        ) : (
          <p className="review-step__missing">지도에서 위치를 아직 안 정했어요.</p>
        )}
      </Row>

      <Row label="시설 정보" onEdit={() => onEdit('attributes')}>
        {answered.length > 0 ? (
          <ul className="review-step__answers">
            {answered.map((item) => (
              <li key={item.key}>
                <span className="review-step__answer-label">{item.label}</span>
                <span className="review-step__answer-value">{item.value}</span>
              </li>
            ))}
          </ul>
        ) : (
          // 안 채운 것이 잘못이 아니라고 말해둡니다. 여기서 채우라고 하면
          // 앞 단계에서 "빈칸도 정보예요"라고 한 말을 뒤집는 셈입니다.
          <p className="review-step__missing">채운 것이 없어요. 이대로 보내도 괜찮아요.</p>
        )}
      </Row>
    </section>
  );
}

function Row({
  label,
  onEdit,
  children,
}: {
  label: string;
  onEdit: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="review-step__row">
      <div className="review-step__head">
        <h3 className="review-step__label">{label}</h3>
        {/*
          이름을 직접 붙입니다. 화면에는 "고치기"만 보이지만 넷이 나란히
          있어서, 화면을 안 보는 사람에게 똑같이 들리면 고를 수 없습니다.
          숨긴 글자를 덧붙이는 방법은 어떤 도구가 그것을 이름 계산에
          넣는지가 갈려서, 확실한 쪽을 씁니다.
        */}
        <button
          type="button"
          className="review-step__edit"
          aria-label={`고치기: ${label}`}
          onClick={onEdit}
        >
          고치기
        </button>
      </div>
      <div className="review-step__value">{children}</div>
    </div>
  );
}

/**
 * 채운 속성만 조회 화면과 같은 말로 바꿉니다.
 *
 * describeAttribute는 Place를 받으므로 초안을 잠시 그 모양으로 맞춥니다.
 * 확인 화면만을 위한 별도 표현 규칙을 만들지 않기 위해서입니다.
 */
function answeredAttributes(draft: PlaceDraft, definitions: AttributeDefinition[]) {
  const asPlace = {
    id: '',
    schemaVersion: CURRENT_PLACE_SCHEMA_VERSION,
    name: draft.name,
    address: draft.address,
    location: draft.location ?? { lat: 0, lng: 0 },
    categorySlug: draft.categorySlug,
    summary: draft.summary,
    attributes: draft.attributes,
    tags: [],
    photos: [],
    status: 'pending',
    createdAt: '',
    updatedAt: '',
  } as Place;

  return attributesForCategory(definitions, draft.categorySlug)
    .map((definition) => describeAttribute(asPlace, definition))
    .filter((display) => display.state === 'known');
}
