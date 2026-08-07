import type { AttributeValue } from './attributeValue';
import type { Coordinates } from './place';

/**
 * 이미 올라간 장소의 속성을 고치자는 제안.
 *
 * 신규 제출과 다른 타입인 이유는 부분 수정이기 때문입니다. PlaceDraft는
 * "전부 다시 적은 것"이라 빠진 키가 곧 답하지 않은 것이지만, 여기서는
 * 빠진 키가 "손대지 않았다"입니다. 같은 모양에 다른 뜻을 담으면 언젠가
 * 한쪽 규칙으로 다른 쪽을 읽습니다.
 *
 * ---- 세 상태를 어떻게 나누는가 ----
 *
 * 앱 안에서는 "키가 없음 = 모름"으로 씁니다(placeDraft.ts 주석 참고).
 * 그 규칙을 전선 위로 그대로 옮길 수 없습니다. JSON에는 undefined가 없어서
 * JSON.stringify({ a: undefined })는 {}가 됩니다. 즉 "모름으로 되돌리기"를
 * 키를 빼서 표현하면 네트워크를 지나며 조용히 "안 건드림"으로 바뀝니다.
 * 화면에서는 되돌렸는데 서버는 아무것도 안 하고, 사용자에게는 "보냈어요"라고
 * 답합니다. 틀림이 낙관 쪽으로만 나는 종류의 거짓말입니다.
 *
 * 그래서 전선 위에서는 하나를 명시적인 값으로 승격시킵니다.
 *
 *   키가 없음            안 건드림
 *   { from, to: 값 }     이 값으로 바꿔주세요
 *   { from, to: null }   모름으로 되돌려주세요 (키를 지웁니다)
 *   { from: null, to }   비어 있던 것을 채워주세요
 *
 * RFC 7396(JSON Merge Patch)이 같은 문제에 낸 답과 같습니다 — 없는 키는
 * 그대로, null은 삭제.
 *
 * null은 이 패치 안에서만 쓰는 말입니다. Place.attributes에는 절대 들어가지
 * 않습니다. 번역은 applyAttributeChanges 하나만 합니다.
 */

export interface AttributeChange {
  /**
   * 제안한 사람이 화면에서 본 값. 그때 비어 있었으면 null입니다.
   *
   * 이 값이 있어야 "그 사이에 누가 먼저 고쳤다"를 알아볼 수 있습니다.
   * _adminDecide가 쓰는 관용구(지금 상태가 from일 때만 바꾼다)를 필드
   * 단위로 내린 것입니다.
   */
  from: AttributeValue | null;
  /** 바꾸자는 값. 모름으로 되돌리자는 뜻이면 null입니다. */
  to: AttributeValue | null;
}

/** AttributeDefinition.key를 키로 갖습니다. 손대지 않은 속성은 키가 없습니다. */
export type AttributeChanges = Record<string, AttributeChange>;

/**
 * 전선 위를 지나가는 정정 제안 한 건.
 *
 * 폼과 서버가 같은 모양을 봅니다. 한쪽만 바뀌면 조용히 어긋나는 대신
 * 타입에서 걸립니다.
 *
 * 이름과 주소가 없습니다. 일부러입니다 — 구글맵 검색과 일치해야 하는
 * 값이라, 열면 관리자가 판정마다 지도를 열어 대조해야 합니다.
 *
 * 좌표는 한때 같은 이유로 닫아뒀고 "틀린 주소는 삭제 후 재등록이 맞다"고
 * 적어뒀습니다. 그 문장이 틀렸습니다. 삭제 경로가 만들어진 적이 없고,
 * 만들었더라도 그 장소에 쌓인 후기가 함께 사라집니다 -- 폐업 처리가
 * 장소를 지우지 않고 내리기만 하는 이유가 정확히 그것입니다(_editDecide).
 * 장소는 실제로 있고 핀만 틀린 경우를 고칠 길이 아예 없었습니다.
 *
 * 추천 이유도 없습니다. 등록한 사람이 쓴 글이고, 뒷사람 이야기는 방문
 * 후기로 쌓입니다.
 */
export interface PlaceEditDraft {
  placeId: string;
  /**
   * 제안한 사람이 본 카테고리.
   *
   * 바꾸자는 값이 아니라 맥락입니다. 속성이 이 카테고리에 쓸 수 있는 것인지
   * 보는 데 씁니다 -- 같은 키라도 카테고리에 따라 허용 여부가 다릅니다.
   */
  categorySlug: string;
  changes: AttributeChanges;
  /** 카테고리를 바꾸자는 제안. 그대로면 없습니다. */
  newCategorySlug?: string;
  /** 문을 닫았다는 신고. 이때는 note가 필수입니다. */
  closed?: boolean;
  /**
   * 가봤는데 목록이 다 맞다는 확인.
   *
   * 아무것도 안 바꾸는 제출이라 changes가 비어 있습니다. 그래도 버릴 수
   * 없는 정보입니다 -- 마지막 확인 시각을 새로 고칠 수 있는 유일한
   * 근거이기 때문입니다.
   */
  confirmed?: boolean;
  /**
   * 이 장소에 더하자는 링크. 선택입니다.
   *
   * 이미 지도에 있는 곳에 릴스를 붙이려면 장소를 다시 제출할 수는 없어서,
   * 이 폼이 그 유일한 길입니다.
   *
   * changes에 넣지 않습니다. changes는 "본 값 → 바꾸자"의 짝이고 링크는
   * 대개 없던 것을 새로 붙이는 일이라 본 값이 빈칸입니다.
   */
  link?: string;
  /**
   * 핀을 여기로 옮기자는 제안. 선택입니다.
   *
   * 이름·주소는 여전히 없습니다. 그건 구글맵이 진실의 출처라 판정마다
   * 바깥에서 확인해야 하는 값입니다. 좌표는 반대로 그 자리에 서 본 사람이
   * 더 잘 압니다 -- 등록 폼이 이미 손으로 핀을 찍게 하고 카테고리마다
   * 어디에 맞추라고 알려주는데(공원은 정문이 아니라 놀이터 자리),
   * 정정에서만 그걸 막고 있었습니다.
   *
   * changes에 넣지 않습니다. changes의 값은 속성 정의를 거쳐 검증되는데
   * 좌표는 정의가 없고, 무엇보다 위경도는 항상 짝으로 움직여야 합니다.
   */
  location?: Coordinates;
  /** 왜 그렇게 아는지. 속성만 고칠 때는 없어도 됩니다. */
  note?: string;
}

export interface ApplyResult {
  /** 반영한 결과. 이대로 저장하세요. */
  attributes: Record<string, AttributeValue>;
  /** 실제로 반영한 키. */
  applied: string[];
  /**
   * 제안자가 본 값이 지금 값과 달라 반영하지 않은 키.
   *
   * 실패가 아닙니다. 그 사이에 누가 먼저 고쳤다는 뜻입니다. 관리자에게
   * 보여주고 판단을 맡기라고 버리지 않고 모읍니다.
   */
  stale: string[];
}

/**
 * 제안을 지금 값 위에 얹습니다.
 *
 * 원본을 건드리지 않고 새 묶음을 돌려줍니다. 부르는 쪽이 결과를 저장할지
 * 말지 정할 수 있어야 하는데, 자리에서 고치면 그 선택지가 사라집니다.
 *
 * 관리자가 일부만 고르는 경우(EditCard의 행별 체크박스)는 여기서 다루지
 * 않습니다. 고른 것만 남긴 changes를 넘기세요. 이 함수가 선택까지 알면
 * "무엇을 반영하나"와 "무엇을 고르나"가 한 곳에 섞입니다.
 */
export function applyAttributeChanges(
  current: Record<string, AttributeValue>,
  changes: AttributeChanges,
): ApplyResult {
  const attributes = { ...current };
  const applied: string[] = [];
  const stale: string[] = [];

  for (const [key, change] of Object.entries(changes)) {
    // 바꾸자는 값이 본 값과 같으면 제안이 아닙니다. 폼에서 골랐다가
    // 되돌린 흔적이라 조용히 버립니다.
    if (sameValue(change.from, change.to)) continue;

    if (!sameValue(current[key] ?? null, change.from)) {
      stale.push(key);
      continue;
    }

    if (change.to === null) delete attributes[key];
    else attributes[key] = change.to;

    applied.push(key);
  }

  return { attributes, applied, stale };
}

/**
 * 두 값이 같은가.
 *
 * 다중 선택은 집합입니다. 고른 순서는 뜻이 아니라서, 순서만 다른 것을
 * 다르다고 보면 아무것도 안 바꾼 제안이 "그새 바뀐 값"으로 잡힙니다.
 */
export function sameValue(a: AttributeValue | null, b: AttributeValue | null): boolean {
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b)) return false;
    if (a.length !== b.length) return false;

    const left = new Set(a);
    return b.every((item) => left.has(item));
  }

  return a === b;
}
