import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Coordinates, Place } from '../shared/place';
import { emptyDraft, type PlaceDraft } from '../shared/placeDraft';
import { keepUsableAttributes } from '../shared/attributesForCategory';
import { josa } from '../shared/validateAttributes';
import type { AttributeDefinition, Category } from '../shared/taxonomy';
import { validateDraft, type DraftField, type ValidatedDraft } from '../shared/validateDraft';
import type { PlaceFinder } from './findPlaceByName';
import type { SubmitResult } from './submitPlace';
import { AttributeStep } from './AttributeStep';
import { BasicsStep } from './BasicsStep';
import { LocationStep } from './LocationStep';
import { ReviewStep } from './ReviewStep';
import { debugEnabled } from '../shared/debugMode';
import { FeedbackLink } from '../shared/FeedbackLink';
import { clearDraft, readDraft, writeDraft } from './draftStorage';
import './SubmitFlow.css';

/**
 * 세 단계를 잇습니다.
 *
 *   어떤 곳이에요?(위치 포함)  →  부모가 궁금해할 것(선택)  →  이대로 보낼까요?
 *
 * 마지막 단계는 통째로 건너뛸 수 있습니다. 속성을 하나도 안 채워도 장소는
 * 지도에 오릅니다. 채우라고 붙잡으면 아무것도 안 들어옵니다.
 *
 * 검증은 "다음"을 누른 그 순간에만 합니다. 적는 도중에 빨간 글씨를 띄우는 것은
 * 아직 틀리지 않은 사람에게 틀렸다고 말하는 것입니다. 대신 한 번 오류가
 * 붙은 뒤에는 고치는 대로 사라져야 하므로, 값이 바뀌면 그 칸의 오류를 지웁니다.
 */

type StepName = 'basics' | 'attributes' | 'review';

/** 각 단계에서 다음으로 가기 전에 확인할 것들입니다. */
const REQUIRED: Record<StepName, DraftField[]> = {
  // 위치가 여기 있는 이유는 아래 ORDER 주석에 적었습니다.
  /*
   * link가 여기 있어야 하는 이유.
   *
   * 빠져 있었습니다. 그런데 validateDraft는 링크를 검사하므로, 모양이 틀린
   * 주소는 이 관문을 지나 마지막까지 갔다가 거기서 조용히 걸렸습니다.
   * 링크 칸은 이 단계에 있어서 확인 화면에는 오류가 그려질 자리가 없고,
   * 그래서 보내기를 눌러도 아무 일도 안 일어났습니다. 몇 번을 눌러도요.
   *
   * 실제로 한 사용자가 여기 갇혔습니다. 인스타 주소를 https:// 없이
   * 붙여넣는 것은 드문 일이 아니라 기본값에 가깝습니다.
   *
   * 검사하는 칸은 그 칸이 보이는 단계에서 막아야 합니다.
   */
  basics: ['name', 'categorySlug', 'summary', 'location', 'address', 'link'],
  /*
   * 여기 적힌 것은 고정 코어뿐이라 속성 단계는 비어 있습니다.
   * 속성은 이 목록이 아니라 attributeFieldErrors로 막습니다 -- 어떤 키가
   * 있는지 코드가 미리 알 수 없어서 이름을 적어둘 수가 없습니다.
   */
  attributes: [],
  review: [],
};

/** 속성 오류가 생기는 단계. 확인 화면에서 걸리면 여기로 데려갑니다. */
const ATTRIBUTE_STEP: StepName = 'attributes';

/**
 * 무엇을 먼저 물을지.
 *
 * 두 번 바꿨습니다. 처음에는 위치가 맨 앞이었습니다. "제출하는 가장 흔한
 * 순간은 지금 그 카페에 앉아 있을 때"라는 전제였는데, 집에서 가본 곳을
 * 떠올리며 넣을 때는 이름은 알아도 우편번호를 알 길이 없어 첫 화면부터
 * 막혔습니다. 그래서 위치를 맨 뒤로 보냈더니, 이번에는 지금 있는 곳과
 * 등록하려는 곳이 멀 때 지도에서 그 자리를 찾기가 어려웠습니다.
 *
 * 이제 위치는 이름 바로 옆에 있습니다. 이름과 위치는 같은 질문의 두 조각이고,
 * 이름을 적는 순간 그 이름으로 지도에서 찾아줄 수 있기 때문입니다. 서로
 * 떨어져 있으면 그 연결이 끊깁니다.
 *
 * 마지막은 확인입니다. 무엇을 보내는지 한 화면에서 보고, 고칠 것이 있으면
 * 그 단계로 돌아갑니다.
 */
const ORDER: StepName[] = ['basics', 'attributes', 'review'];

/**
 * 보내는 동안의 상태.
 *
 * 이 넷을 한 곳에 두는 이유가 있습니다. 따로 두면 "성공"과 "실패"가 화면에서
 * 똑같아집니다. 둘 다 그냥 폼이 닫히는 것이죠. 그러면 연결이 끊겨 못 보낸
 * 사람이 등록됐다고 믿고 돌아갔다가, 며칠 뒤 지도에 없는 것을 보고
 * 처음부터 다시 씁니다. 대부분은 다시 쓰지 않습니다.
 */
type SubmitState =
  | { phase: 'idle' }
  | { phase: 'sending' }
  | { phase: 'failed'; message: string; detail?: string }
  | { phase: 'done'; name: string; approved: boolean };

export interface SubmitFlowProps {
  categories: Category[];
  definitions: AttributeDefinition[];
  /** 이미 지도에 있는 장소. 근처 중복을 알려주는 데 씁니다. */
  places?: Place[];
  /** 없으면 이름으로 찾기 버튼을 그리지 않습니다. */
  findPlace?: PlaceFinder;
  /**
   * 지도 자리. 위치 단계에서만 부릅니다.
   *
   * 완성된 요소가 아니라 함수로 받는 이유는, 지도 안의 핀이 초안의 좌표와
   * 양방향으로 이어져야 하기 때문입니다. 초안은 이 컴포넌트가 들고 있으므로
   * 바깥에서 미리 만들어 넘기면 그 연결이 끊깁니다.
   */
  renderMap?: (props: {
    center: Coordinates | null;
    onChange: (location: Coordinates) => void;
  }) => ReactNode;
  /** 결과를 돌려줘야 합니다. 실패했는데 성공처럼 닫으면 적은 것이 사라집니다. */
  onSubmit: (draft: ValidatedDraft) => Promise<SubmitResult>;
  onCancel: () => void;
  /**
   * 보내면 승인 없이 바로 지도에 오르는지.
   *
   * 관리자가 로그인한 브라우저에서만 참입니다. 이 값으로 무엇을 열거나
   * 감추지 않습니다 -- 오직 마지막 문구만 바꿉니다. 승인을 건너뛸지는
   * 서버가 토큰을 확인해서 정하고, 화면은 그 사실을 미리 알려줄 뿐입니다.
   */
  publishesNow?: boolean;
  /** 테스트와 미리보기에서 갈아끼웁니다. */
  storage?: Storage;
}

export function SubmitFlow({
  categories,
  definitions,
  places = [],
  findPlace,
  renderMap,
  onSubmit,
  onCancel,
  publishesNow = false,
  storage = sessionStorage,
}: SubmitFlowProps) {
  const bodyRef = useRef<HTMLDivElement>(null);
  // 부모가 렌더마다 새 함수를 넘겨도 리스너를 다시 달지 않습니다.
  const onClose = useRef(onCancel);
  onClose.current = onCancel;
  const [step, setStep] = useState<StepName>(ORDER[0]);
  const [draft, setDraft] = useState<PlaceDraft>(() => readDraft(storage));
  const [errors, setErrors] = useState<Partial<Record<DraftField, string>>>({});
  const [submitState, setSubmitState] = useState<SubmitState>({ phase: 'idle' });

  useEffect(() => {
    writeDraft(storage, draft);
  }, [storage, draft]);

  /*
   * 단계가 바뀌면 맨 위로 올리고 제목에 포커스를 옮깁니다.
   *
   * 같은 상자를 계속 쓰기 때문에 스크롤 위치가 그대로 남습니다. 첫 단계
   * 아래쪽에서 다음을 누르면 두 번째 단계가 중간부터 보이고, 운이 나쁘면
   * 첫 질문을 지나쳐 버립니다.
   *
   * 제목에 포커스를 주는 것은 화면을 안 보는 사람을 위해서입니다. 그래야
   * 새 단계의 제목이 읽히고, 다음 Tab이 그 단계의 첫 칸으로 갑니다.
   */
  useEffect(() => {
    const body = bodyRef.current;
    body?.scrollTo?.({ top: 0 });

    const heading = body?.querySelector('h2');
    if (!heading) return;
    // 제목은 원래 포커스를 받지 않는 요소입니다. Tab 순서에는 넣지 않고
    // 우리가 옮길 때만 받을 수 있게 -1을 답니다. 각 단계 컴포넌트가 저마다
    // 이걸 기억하게 하는 대신 여기서 한 번에 겁니다.
    heading.tabIndex = -1;
    heading.focus();
  }, [step]);

  /*
   * Esc로 닫습니다. 상세 시트는 되는데 폼만 안 되면, 같은 제품 안에서
   * 규칙이 둘이 됩니다. 적은 것은 보관되므로 닫아도 잃는 것이 없습니다.
   *
   * 보내는 중에는 받지 않습니다. 요청은 살아 있는데 화면만 사라지면
   * 사용자는 무슨 일이 일어났는지 알 수 없습니다.
   */
  const closable = submitState.phase !== 'sending';
  useEffect(() => {
    if (!closable) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose.current();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [closable]);

  const patch = (changes: Partial<PlaceDraft>) => {
    setDraft((current) => {
      const next = { ...current, ...changes };
      if (changes.categorySlug === undefined) return next;

      /*
       * 분류가 바뀌면 그 분류에서 답할 수 없게 된 값을 버립니다.
       *
       * 안 버리면 그 값이 초안에 남는데, 화면은 새 분류의 칸만 그리니
       * 어디에도 안 보입니다. 그런데 검증은 봅니다 -- 보내기가 막히고
       * 막은 이유로 지목된 칸이 어느 단계에도 없는 상태가 됩니다.
       * 초안이 저장소에 남아 폼을 닫았다 열어도 그대로입니다.
       *
       * 묻지 않고 버리는 이유는 이것이 사용자가 적은 값이 틀린 것이
       * 아니라 우리가 만든 상태이기 때문입니다.
       */
      return {
        ...next,
        attributes: keepUsableAttributes(next.attributes, definitions, next.categorySlug),
      };
    });
    // 고치는 중인 칸의 오류는 즉시 거둡니다. 이미 고쳤는데도 빨간 글씨가
    // 남아 있으면 무엇이 문제인지 알 수 없습니다.
    setErrors((current) => {
      const next = { ...current };
      for (const key of Object.keys(changes)) delete next[key as DraftField];
      return next;
    });
  };

  /*
   * 검증도 정리한 값으로 합니다.
   *
   * 위에서 이미 버리는데 여기서 또 거릅니다. 들어오는 문이 둘이라서입니다 --
   * 분류를 바꾸는 것 말고, **저장소에서 되살린 초안**이 있습니다. 속성
   * 이름을 바꾸거나 지우고 배포하면 어제 적다 만 사람의 초안에 그 키가
   * 그대로 남아 있는데, 그 사람은 분류를 안 바꿔도 같은 막다른 길에
   * 들어섭니다. 위쪽 갈래는 그 길을 지나지 않습니다.
   *
   * 두 곳이 동시에 틀려야 사고가 나도록 둔 것이니 어느 한쪽도 걷어내지
   * 마세요. 여기만 두면 AttributeStep이 값을 고칠 때마다 버린 키를 다시
   * 초안에 넣고, 위만 두면 되살린 초안이 안 걸러집니다.
   */
  const result = validateDraft(
    { ...draft, attributes: keepUsableAttributes(draft.attributes, definitions, draft.categorySlug) },
    categories,
    definitions,
  );

  /*
   * 주소를 고친 뒤 핀을 안 맞춘 상태.
   *
   * validateDraft에 넣지 않습니다. 그쪽은 서버도 함께 쓰는데, 이 판단의
   * 재료가 보내는 쪽이 정하는 값이라 서버가 믿을 이유가 없습니다. 믿는
   * 척하면 적대적인 제출은 그냥 참으로 적어 보내고, 정직한 옛 초안만
   * 거절당합니다. 화면이 사고를 막는 장치로 화면에 둡니다.
   *
   * 없는 표시를 어긋남으로 읽지 않습니다.
   *
   * 거짓일 때만 막습니다. 없는 것(undefined)은 이 장치가 생기기 전에
   * 저장된 초안이거나 아직 아무것도 안 한 상태인데, 그걸 어긋남으로 보면
   * 어제 적다 만 사람이 오늘 이유 없이 막힙니다.
   *
   * 그래도 새는 곳이 없습니다. 주소만 적고 핀을 한 번도 안 놓은 사람은
   * 좌표가 없어서 location 오류에 이미 걸립니다. 핀이 있다는 것은 누군가
   * 놓았다는 뜻이고, 놓은 뒤에 주소를 고쳤다면 그 순간 거짓이 적힙니다.
   */
  const pinUnchecked = draft.location !== null && draft.pinSetAfterAddress === false;

  /*
   * 한 번 막힌 뒤부터 보여줍니다.
   *
   * 주소를 고치는 순간부터 띄우면 글자를 치는 내내 빨간 줄이 서 있습니다.
   * 그건 고치는 일을 방해합니다. 대신 한 번 막히고 나면, 고칠 때까지
   * 계속 보입니다 -- 그리고 핀을 맞추는 순간 저절로 사라집니다.
   */
  const [pinBlocked, setPinBlocked] = useState(false);

  /*
   * 속성도 한 번 막힌 뒤부터 보여줍니다.
   *
   * 문구를 담아두지 않고 "막힌 적이 있다"만 기억합니다. 담아두면 값을
   * 고쳤는데도 옛 문구가 남아서, 지우는 규칙을 따로 또 써야 합니다.
   * 지금 틀린 것이 무엇인지는 result가 매번 다시 계산합니다.
   *
   * 이게 없으면 60을 적으려고 6을 지나는 동안 붉은 줄이 서 있습니다.
   * 폼의 다른 칸들은 전부 「다음」을 누른 뒤에만 말합니다.
   */
  const [attributesBlocked, setAttributesBlocked] = useState(false);
  const blockingKeys = Object.keys(result.attributeFieldErrors);
  const shownAttributeErrors = attributesBlocked ? result.attributeFieldErrors : {};

  /*
   * 버튼 위에 남는 줄. 어느 칸이 막는지만 말합니다.
   *
   * 왜 틀렸는지는 칸 옆에 이미 붙어 있습니다. 같은 문장을 두 곳에 두면
   * 한 번 읽고 나머지는 눈이 건너뜁니다. 이 줄이 따로 있어야 하는 이유는
   * 스크롤입니다 -- 칸이 화면 밖으로 나가도 버튼 위에는 남습니다.
   *
   * 여럿이면 이름을 나열하지 않습니다. 402px에서 세 줄이 되는데, 붉은
   * 칸이 이미 어디인지 말하고 있습니다.
   */
  const blocker = attributesBlocked && blockingKeys.length > 0 ? summarize(blockingKeys) : null;

  function summarize(keys: string[]): string {
    if (keys.length > 1) return `고쳐야 할 곳이 ${keys.length}개 있어요.`;

    const label = definitions.find((definition) => definition.key === keys[0])?.label;
    // 정의가 그새 내려갔으면 이름을 부를 수 없습니다. 그래도 막힌 사실은
    // 말해야 합니다 -- 침묵하면 버튼이 죽은 것으로 보입니다.
    if (!label) return '고쳐야 할 곳이 있어요.';

    return `${label}${josa(label, '을', '를')} 고쳐야 넘어갈 수 있어요.`;
  }

  const goNext = async () => {
    // 이미 보내는 중입니다. 아무 반응이 없는 버튼은 반드시 다시 눌리는데,
    // 그러면 같은 장소가 승인 대기 줄에 두 번 쌓입니다. 근처 중복 안내로도
    // 못 막습니다. 둘 다 아직 지도에 없으니까요.
    if (submitState.phase === 'sending') return;

    const blocking = REQUIRED[step].filter((field) => result.fieldErrors[field]);
    if (blocking.length > 0) {
      setErrors(Object.fromEntries(blocking.map((field) => [field, result.fieldErrors[field]!])));
      // 오류가 화면 밖에 뜨면 버튼을 눌러도 아무 일이 없는 것으로 보입니다.
      // 다음 그림에 오류가 붙은 뒤에 옮겨야 하므로 한 프레임 기다립니다.
      requestAnimationFrame(showFirstError);
      return;
    }

    /*
     * 어긋난 채로는 이 단계를 못 지납니다.
     *
     * 여기서 막으면 제출도 함께 막힙니다 -- 주소와 지도가 이 단계에 있어서
     * 여길 지나지 않고 보내는 길이 없습니다. 마지막에 막는 것보다 낫습니다.
     * 다 채운 뒤에 되돌려 보내면, 고치는 데 드는 품이 그만큼 커집니다.
     */
    if (REQUIRED[step].includes('address') && pinUnchecked) {
      setPinBlocked(true);
      requestAnimationFrame(showFirstError);
      return;
    }

    /*
     * 속성이 막고 있으면 이 단계를 못 지납니다.
     *
     * 링크를 basics로 옮길 때 배운 것과 같은 자리입니다 -- 검사하는 칸은
     * 그 칸이 보이는 단계에서 막습니다. 여기서 안 막으면 확인 화면까지
     * 가서야 걸리는데, 거기에는 그 칸이 없습니다.
     */
    if (step === ATTRIBUTE_STEP && blockingKeys.length > 0) {
      setAttributesBlocked(true);
      requestAnimationFrame(showFirstError);
      return;
    }

    const index = ORDER.indexOf(step);
    if (index < ORDER.length - 1) return setStep(ORDER[index + 1]);

    /*
     * 마지막 단계입니다. 여기서는 전부를 다시 봅니다. 앞 단계를 지나온 뒤에도
     * 값이 바뀌었을 수 있고, 속성 오류는 어느 단계에도 속하지 않습니다.
     *
     * 걸린 칸이 다른 단계에 있으면 그 단계로 데려갑니다.
     *
     * 전에는 오류만 적어두고 끝냈습니다. 그 칸이 이 화면에 없으면 오류가
     * 그려질 자리도 없어서, 누른 사람에게는 버튼이 죽은 것으로 보였습니다.
     * 아무 일도 안 일어나는 버튼은 고장보다 나쁩니다 -- 고장은 눈에 보이고
     * 이것은 자기가 뭘 잘못했는지 영영 알 수 없습니다.
     *
     * link를 REQUIRED에 넣어 이 경우는 앞에서 막히지만, 여기를 고치는 것은
     * 다음에 또 생길 칸을 위한 것입니다. 검사하는 칸과 막는 칸의 목록이
     * 갈라지는 일은 반드시 다시 일어납니다.
     */
    if (!result.value) {
      setErrors(result.fieldErrors);
      if (blockingKeys.length > 0) setAttributesBlocked(true);

      const stuck = Object.keys(result.fieldErrors)[0] as DraftField | undefined;
      const owner = stuck
        ? ORDER.find((name) => REQUIRED[name].includes(stuck))
        : // 고정 코어는 멀쩡한데 속성이 막는 경우입니다. 그 칸은 이
          // 화면에 없으므로 있는 곳으로 데려갑니다.
          (blockingKeys.length > 0 ? ATTRIBUTE_STEP : undefined);
      if (owner && owner !== step) setStep(owner);
      // 단계가 바뀌면 그쪽 효과가 맨 위로 올리고 제목에 포커스를 줍니다.
      // 그 뒤에 옮겨야 해서 한 프레임 더 기다립니다.
      requestAnimationFrame(() => requestAnimationFrame(showFirstError));
      return;
    }

    setSubmitState({ phase: 'sending' });
    const outcome = await onSubmit(result.value);

    if (!outcome.ok) {
      // 초안을 그대로 둡니다. 실패했을 때 폼이 비면 그 사람은 다시 쓰지 않습니다.
      return setSubmitState({
        phase: 'failed',
        message: outcome.message,
        detail: outcome.detail,
      });
    }

    // 보관은 여기서 끝냅니다. 보내기 전에 지우면, 못 보냈는데 적은 것만
    // 사라진 상태가 됩니다.
    clearDraft(storage);
    /*
     * 승인 여부는 서버가 답한 것을 그대로 씁니다.
     *
     * 관리자 경로로 보냈다고 승인됐다고 단정하면 안 됩니다. 토큰이 만료돼
     * 평소 경로로 되돌아갔을 수 있고, 그때는 승인 대기가 맞습니다. 화면이
     * 짐작하면 "지도에 올렸어요"를 보고도 지도에 없는 상태가 생깁니다.
     */
    setSubmitState({ phase: 'done', name: result.value.name, approved: outcome.approved === true });
  };

  /** 첫 오류를 화면 안으로 끌어옵니다. 고칠 수 있는 칸이면 거기로 옮깁니다. */
  const showFirstError = () => {
    const body = bodyRef.current;
    if (!body) return;

    const field = body.querySelector<HTMLElement>('[aria-invalid="true"]');
    if (field) {
      field.scrollIntoView?.({ block: 'center' });
      return field.focus();
    }

    // 위치처럼 고칠 칸이 따로 없는 오류는 문구 자체를 보여줍니다.
    body.querySelector<HTMLElement>('.location-step__error')?.scrollIntoView?.({ block: 'center' });
  };

  /**
   * 빈 폼으로 처음부터 다시 시작합니다.
   *
   * 아는 곳을 여러 개 이어서 넣는 사람이 있습니다. 그때마다 지도로 나갔다가
   * 등록 버튼을 다시 찾는 것은 한 장소당 두 번의 헛걸음입니다.
   *
   * 카테고리까지 남겨두면 연달아 넣을 때 더 빠르겠지만 그러지 않습니다.
   * 앞 장소의 값이 남아 있으면 안 고치고 지나가고, 그렇게 들어온 장소는
   * 틀렸다는 티도 안 납니다. 비우는 쪽이 낫습니다.
   */
  const startAnother = () => {
    setDraft(emptyDraft());
    setErrors({});
    setStep(ORDER[0]);
    setSubmitState({ phase: 'idle' });
    // 첫 단계로 되돌리는 것만으로 위의 포커스 효과가 다시 돕니다. 보낸
    // 시점의 단계는 언제나 마지막 단계라 여기서 반드시 값이 바뀝니다.
  };

  const goBack = () => {
    const index = ORDER.indexOf(step);
    // 첫 단계에서 뒤로 가면 폼을 닫습니다. 적은 것은 보존되므로 다시 열면
    // 그대로 이어집니다.
    if (index === 0) return onCancel();
    setStep(ORDER[index - 1]);
  };

  if (submitState.phase === 'done') {
    return (
      <div className="submit-flow" role="dialog" aria-modal="true" aria-label="장소 등록">
        <div className="submit-flow__done">
          <h2 className="submit-flow__done-title">고마워요. 잘 받았어요.</h2>
          {/* 무엇이 접수됐는지 그대로 되돌려줍니다. 이름이 보여야 보낸 것이 맞다고 압니다. */}
          <p className="submit-flow__done-name">{submitState.name}</p>
          <p className="submit-flow__done-note">
            {submitState.approved ? (
              /*
               * 승인 줄을 건너뛴 경우입니다. 여기에 "확인하고 올릴게요"를
               * 그대로 두면, 이미 지도에 있는데도 승인 화면을 또 열어보게
               * 됩니다.
               */
              <>지도에 바로 올렸어요. 지금 가면 보여요.</>
            ) : (
              <>
                확인하고 지도에 올릴게요. 보통 하루 안에요.
                <br />
                그때까지는 지도에서 안 보여요.
              </>
            )}
          </p>
          {/*
            더 넣는 쪽을 주 버튼으로 둡니다. 여기까지 온 사람은 방금 한 번
            보낸 사람이고, 지도는 언제든 돌아갈 수 있어서 놓치는 것이
            없습니다. 반대로 여기서 나가면 등록 버튼을 다시 찾아야 합니다.
          */}
          <button type="button" className="submit-flow__next" onClick={startAnother}>
            장소 더 추가하기
          </button>
          <button type="button" className="submit-flow__back" onClick={onCancel}>
            지도로 돌아가기
          </button>
          {/*
            방금 폼을 한 번 다 지나온 사람입니다. 어떤 칸이 없어서 아쉬웠는지,
            어떤 분류에 넣어야 할지 몰라 망설였는지를 아직 기억하고 있는
            유일한 순간이라 여기 놓습니다. 두 버튼 아래인 것은 일부러입니다 --
            여기까지 온 사람에게 시킬 일은 여전히 등록과 지도 쪽입니다.
          */}
          <FeedbackLink label="이 지도에 더 있으면 좋겠다 싶은 게 있나요?" />
        </div>
      </div>
    );
  }

  const sending = submitState.phase === 'sending';
  const isLast = step === ORDER[ORDER.length - 1];
  const isFirst = step === ORDER[0];

  return (
    <div className="submit-flow" role="dialog" aria-modal="true" aria-label="장소 등록">
      {/*
        몇 번 더 눌러야 하는지 모르는 폼은 첫 "다음"에서 이탈합니다. 특히
        속성 단계가 선택이라는 사실을 그 앞 단계에서는 알 수 없습니다.
      */}
      <p className="submit-flow__progress">
        {ORDER.length}단계 중 {ORDER.indexOf(step) + 1}
      </p>

      <div className="submit-flow__body" ref={bodyRef}>
        {step === 'basics' && (
          <>
            <BasicsStep
              categories={categories}
              draft={draft}
              onChange={patch}
              errors={errors}
              /*
               * 위치를 이름과 카테고리 사이에 끼웁니다.
               *
               * 이름 다음에 바로 주소와 지도가 와야 "이 이름이 이 자리가
               * 맞나"가 한눈에 들어옵니다. 예전에는 카테고리 칩과 추천 이유가
               * 그 사이를 막아서, 402px 화면에서 지도가 51px만 보였습니다.
               * 핀은 늘 화면 밖에 있었고 "현재 위치로 놓기"를 눌러도 아무
               * 일이 없는 것처럼 보였습니다.
               *
               * 첫 화면에 지도와 칩을 둘 다 놓는 것은 자리가 모자라 안 됩니다.
               * 지도를 택했습니다 -- 등록 자체가 막히는 쪽을 먼저 풉니다.
               */
              locationSlot={
                <LocationStep
                  location={draft.location}
                  address={draft.address}
                  // 핀을 지금 놓는 일입니다. 지도를 밀었거나, 찾았거나, 「내 위치」거나.
                  onLocation={(location) => patch({ location, pinSetAfterAddress: true })}
                  onAddress={(address, fromSearch) =>
                    patch({
                      address,
                      addressFromSearch: fromSearch === true,
                      /*
                       * 검색은 주소와 핀을 함께 씁니다. 사람이 고친 주소만
                       * 핀을 옛 자리에 남깁니다.
                       */
                      pinSetAfterAddress: fromSearch === true,
                    })
                  }
                  addressFromSearch={draft.addressFromSearch}
                  // 막힌 뒤부터, 어긋난 동안만. 핀을 맞추면 그 자리에서 사라집니다.
                  pinMismatch={pinBlocked && pinUnchecked}
                  errors={errors}
                  places={places}
                  placeName={draft.name}
                  findPlace={findPlace}
                  /*
                   * 카테고리를 같은 화면에서 고르기 때문에 여기서 이미 알 수
                   * 있습니다. 카페면 가게 입구, 공원이면 놀이터 자리입니다.
                   */
                  pinHint={categories.find((c) => c.slug === draft.categorySlug)?.pinHint}
                >
                      {renderMap?.({
                        center: draft.location,
                        // 지도를 미는 것도 핀을 지금 놓는 일입니다. 어긋남을
                        // 고치는 가장 흔한 방법이라 여기가 빠지면 안 풀립니다.
                        onChange: (location) => patch({ location, pinSetAfterAddress: true }),
                      })}
                </LocationStep>
              }
            />
          </>
        )}

        {step === 'attributes' && (
          <AttributeStep
            definitions={definitions}
            categorySlug={draft.categorySlug}
            values={draft.attributes}
            onChange={(attributes) => patch({ attributes })}
            errors={shownAttributeErrors}
          />
        )}

        {step === 'review' && (
          <ReviewStep
            draft={draft}
            categories={categories}
            definitions={definitions}
            onEdit={setStep}
          />
        )}
      </div>

      {submitState.phase === 'failed' && (
        <p className="submit-flow__error" role="alert">
          {submitState.message}
          {/*
            주소에 ?debug를 붙였을 때만 보입니다. 서버가 우리 메시지를
            돌려주지 못한 경우 사용자 문구만으로는 함수가 없는 건지 죽은
            건지 알 수 없는데, 폰에는 개발자 콘솔이 없습니다.
          */}
          {submitState.detail && debugEnabled() && (
            <span className="submit-flow__error-detail">{submitState.detail}</span>
          )}
        </p>
      )}

      {/*
        안내문과 버튼을 한 틀에 넣습니다. 따로 두면 아래 여백(safe-area)이
        두 번 들어가서, 아이폰에서 화면 아래 1/8이 빈칸이 됩니다.
        순서도 뒤집혀 있었습니다. "관리자 확인 후"는 누르기 전에 읽어야 하는
        말인데 버튼 아래 있었습니다.
      */}
      <div className="submit-flow__footer">
        {/*
          상자입니다. 칸 옆의 붉은 글씨와 일부러 다르게 생겼습니다 --
          둘이 같은 모양이면 화면에 경고가 둘 있는 것으로 읽히는데,
          실제로는 한 가지 일을 두 자리에서 말하는 것입니다.
        */}
        {blocker && (
          <p className="submit-flow__blocker" role="alert">
            <span className="submit-flow__blocker-mark" aria-hidden="true">
              !
            </span>
            {blocker}
          </p>
        )}

        {/*
          누르기 전에 읽어야 하는 말입니다.

          관리자로 로그인한 브라우저에서는 여기 적힌 "관리자 확인 후"가
          거짓말이 됩니다. 보내는 순간 공개되는데 그 사실이 완료 화면에
          가서야 드러나면, 폰을 잠깐 빌려 쓴 사람이나 시험 삼아 넣어본
          장소가 그대로 지도에 남습니다.
        */}
        {isLast && (
          <p className="submit-flow__note">
            {publishesNow ? '보내면 바로 지도에 올라가요.' : '관리자 확인 후 지도에 올라가요.'}{' '}
            {/*
              보내기 직전이 이 링크가 있어야 하는 자리입니다. 여기서 개인정보를
              실제로 넘기게 되므로, 넘긴 뒤에 알려주면 늦습니다.

              새 탭으로 엽니다. 같은 탭에서 나가면 적던 폼이 닫힙니다 --
              초안은 보관되지만, 돌아왔을 때 첫 단계부터 다시 짚어야 합니다.
            */}
            <a
              className="submit-flow__legal"
              href="/privacy"
              target="_blank"
              rel="noopener noreferrer"
            >
              개인정보처리방침
            </a>
          </p>
        )}

        <div className="submit-flow__actions">
          <button
            type="button"
            className="submit-flow__back"
            onClick={goBack}
            // 보내는 도중에 뒤로 가면 요청은 살아 있는데 화면만 물러납니다.
            disabled={sending}
          >
            {isFirst ? '그만두기' : '이전'}
          </button>
          <button
            type="button"
            className="submit-flow__next"
            onClick={goNext}
            disabled={sending}
            aria-busy={sending}
          >
            {nextLabel(isLast, submitState)}
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * 버튼 안에서 라벨만 바꿉니다.
 *
 * 전체를 덮는 스피너를 띄우지 않는 이유는, 기다리는 대상이 "불러올 내용"이
 * 아니라 "내가 방금 한 일의 결과"이기 때문입니다. 내용이 사라지면 보낸 것이
 * 무엇이었는지도 같이 사라집니다.
 */
function nextLabel(isLast: boolean, state: SubmitState): string {
  if (state.phase === 'sending') return '보내는 중…';
  if (!isLast) return '다음';
  return state.phase === 'failed' ? '다시 보내기' : '보내기';
}
