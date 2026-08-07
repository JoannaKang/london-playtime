import type { ReactNode } from 'react';
import { MAX_LINK } from '../shared/placeLink';
import type { PlaceDraft } from '../shared/placeDraft';
import type { Category } from '../shared/taxonomy';
import type { DraftField } from '../shared/validateDraft';
import { CategoryChoice } from './CategoryChoice';
import './BasicsStep.css';

/**
 * 이게 뭐고 왜 좋았는지 묻는 단계.
 *
 * 셋을 한 화면에 둔 이유는 같은 질문의 세 조각이기 때문입니다. 셋 다 짧고,
 * 셋 다 필수이고, 답하는 사람 머릿속에서 나뉘지 않습니다.
 *
 * 이름을 영문으로 받는 이유는 이 값이 구글 지도 딥링크의 열쇠이기 때문입니다.
 * 시트의 "길찾기"와 "영업시간·리뷰 보기"가 이 이름으로 검색을 엽니다.
 * 다만 한글로 적었다고 막지는 않습니다. 런던에도 한글 간판을 단 가게가 있고,
 * 진짜 제출을 막는 쪽이 검색이 한 번 빗나가는 것보다 손해가 큽니다.
 *
 * 힌트를 한 줄로 줄이면서 "없으면 아는 이름으로"를 덧붙였습니다. 두 줄짜리
 * 힌트가 첫 화면의 세로를 먹기도 했지만, 그보다 예전 문구가 구글 지도에
 * 없는 곳을 등록하려는 사람을 첫 칸에서 멈춰 세웠습니다. 베이비 클래스가
 * 대개 그렇습니다.
 */

/** 이 길이는 validateDraft와 맞춰 둡니다. 폼이 통과시킨 값을 서버가 거절하면 안 됩니다. */
const MAX_NAME = 120;
const MAX_SUMMARY = 300;
/** 남은 여유가 이만큼 아래로 떨어지면 셈을 보여줍니다. */
const COUNT_FROM = MAX_SUMMARY - 40;

export type BasicsDraft = Pick<PlaceDraft, 'name' | 'categorySlug' | 'summary' | 'link'>;

export interface BasicsStepProps {
  categories: Category[];
  draft: BasicsDraft;
  onChange: (patch: Partial<BasicsDraft>) => void;
  /** 다음으로 넘어가려 할 때 채워집니다. 적는 도중에는 비어 있습니다. */
  errors?: Partial<Record<DraftField, string>>;
  /**
   * 이름과 카테고리 사이에 들어갈 것. 위치 블록이 여기 옵니다.
   *
   * 이 자리를 슬롯으로 여는 이유는 순서 때문입니다. 이름 다음에 바로
   * 주소와 지도가 와야 "이 이름이 이 자리가 맞나"가 한눈에 들어옵니다.
   * 그러려면 위치가 이 컴포넌트의 한복판에 끼어야 하는데, 위치를 이
   * 안으로 들여오면 이 컴포넌트가 지도 SDK까지 알게 됩니다.
   */
  locationSlot?: ReactNode;
}

export function BasicsStep({
  categories,
  draft,
  onChange,
  errors = {},
  locationSlot,
}: BasicsStepProps) {
  const showCount = draft.summary.length >= COUNT_FROM;

  return (
    <section className="basics-step">
      <h2 className="basics-step__title">어떤 곳이에요?</h2>

      <div className="basics-step__field">
        <label className="basics-step__label" htmlFor="place-name">
          장소 이름
        </label>
        <p className="basics-step__hint" id="place-name-hint">
          구글 지도에 나오는 영문 이름으로요. 없으면 아는 이름으로 적어도 돼요.
        </p>
        <input
          id="place-name"
          className="basics-step__input"
          type="text"
          value={draft.name}
          maxLength={MAX_NAME}
          placeholder="Dishoom Covent Garden"
          onChange={(event) => onChange({ name: event.target.value })}
          aria-describedby={describe('place-name-hint', errors.name && 'place-name-error')}
          aria-invalid={errors.name ? true : undefined}
        />
        {errors.name && (
          <p className="basics-step__error" id="place-name-error">
            {errors.name}
          </p>
        )}
      </div>

      {locationSlot}

      <CategoryChoice
        categories={categories}
        value={draft.categorySlug}
        onChange={(categorySlug) => onChange({ categorySlug })}
        error={errors.categorySlug}
      />

      <div className="basics-step__field">
        <label className="basics-step__label" htmlFor="place-summary">
          왜 좋았나요
        </label>
        <p className="basics-step__hint" id="place-summary-hint">
          이게 이 지도의 전부예요. 다른 부모가 갈지 말지 정하는 근거가 돼요.
        </p>
        <textarea
          id="place-summary"
          className="basics-step__input basics-step__input--long"
          value={draft.summary}
          maxLength={MAX_SUMMARY}
          rows={3}
          /*
           * 예시가 고른 카테고리를 따라갑니다.
           *
           * 한동안 카페 예시 한 줄이 하드코딩돼 있어서, 공원을 등록하는
           * 사람도 "유모차를 끌고 들어가도 자리를 옮겨주고"를 봤습니다.
           * 예시가 도움이 아니라 이 서비스가 여기를 모른다는 증거가 되는
           * 상태입니다 -- Category.reviewHint 주석이 경고한 그것입니다.
           *
           * 아직 안 골랐으면 일반적인 말로 내려앉습니다. 카테고리는 이
           * 칸보다 위에 있어서 대개 이미 골라져 있습니다.
           */
          placeholder={
            categories.find((category) => category.slug === draft.categorySlug)?.summaryExample ??
            '아이와 갔을 때 무엇이 좋았는지 한 줄로 적어주세요.'
          }
          onChange={(event) => onChange({ summary: event.target.value })}
          aria-describedby={describe(
            'place-summary-hint',
            showCount && 'place-summary-count',
            errors.summary && 'place-summary-error',
          )}
          aria-invalid={errors.summary ? true : undefined}
        />
        {showCount && (
          <p className="basics-step__count" id="place-summary-count" aria-live="polite">
            {draft.summary.length} / {MAX_SUMMARY}자
          </p>
        )}
        {errors.summary && (
          <p className="basics-step__error" id="place-summary-error">
            {errors.summary}
          </p>
        )}
      </div>

      {/*
        링크.

        추천 이유 바로 아래입니다. 시트에서 카드가 서는 자리와 같아서,
        적는 순서와 읽히는 순서가 어긋나지 않습니다.

        재배치 뒤로는 접힘선 아래라 첫 화면 세로를 한 픽셀도 안 먹습니다.
        "선택 항목이 늘면 완료율이 떨어진다"는 규칙은 생각을 요구하는
        질문에 대한 것이고, 붙여넣기 한 번이고 답이 이미 손에 있는 칸은
        그 부류가 아닙니다. 그래도 (선택)을 라벨에 박고 다음을 막지 않습니다.
      */}
      <div className="basics-step__field">
        <label className="basics-step__label" htmlFor="place-link">
          링크 <span className="basics-step__optional">(선택)</span>
        </label>
        <p className="basics-step__hint" id="place-link-hint">
          인스타 릴스나 홈페이지 주소요. 붙여넣기만 하면 돼요.
        </p>
        <input
          id="place-link"
          className="basics-step__input"
          /*
           * type="url"입니다. 폰 자판이 주소용으로 바뀌고, 사파리가 첫
           * 글자를 대문자로 만들거나 자동수정하는 것을 함께 막아야 합니다.
           * 붙여넣은 주소가 조용히 망가지면 무엇이 틀렸는지 알기 어렵습니다.
           */
          type="url"
          inputMode="url"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          value={draft.link}
          maxLength={MAX_LINK}
          placeholder="https://"
          onChange={(event) => onChange({ link: event.target.value })}
          aria-describedby={describe('place-link-hint', errors.link && 'place-link-error')}
          aria-invalid={errors.link ? true : undefined}
        />
        {errors.link && (
          <p className="basics-step__error" id="place-link-error">
            {errors.link}
          </p>
        )}
      </div>
    </section>
  );
}

/** 안 그린 곳을 가리키면 스크린 리더가 빈 설명을 읽습니다. */
function describe(...ids: (string | false | undefined)[]): string {
  return ids.filter(Boolean).join(' ');
}
