import type { Coordinates } from './place';

/**
 * 제출 폼이 만들고 서버로 보내는 초안.
 *
 * Place와 일부러 다른 타입입니다. Place에는 서버만 정할 수 있는 값들이
 * 들어 있는데(id, status, createdAt, schemaVersion), 그 필드를 클라이언트
 * 타입에 두는 순간 누군가는 채워 보냅니다. 익명 제출을 받는 서비스에서
 * status를 클라이언트가 정할 수 있으면 승인 절차 자체가 없는 것과 같습니다.
 * 보낼 수 없게 하는 가장 확실한 방법은 타입에 자리를 만들지 않는 것입니다.
 *
 * 값이 전부 느슨한 이유는 이것이 "작성 중"의 모양이기 때문입니다.
 * 1단계에서는 좌표만 있고 이름은 빈 문자열입니다. 검증은 validateDraft가
 * 한 번에 하고, 통과한 결과만 ValidatedDraft로 나옵니다.
 */
export interface PlaceDraft {
  /** 지도에서 정하기 전에는 없습니다. */
  location: Coordinates | null;
  /** 영문 원본. 구글 지도 검색·길찾기와 일치해야 합니다. */
  name: string;
  /** 전체 주소도 되고 우편번호만 적어도 됩니다. */
  address: string;
  /**
   * 주소를 구글에서 찾아 채웠는지.
   *
   * 확인 화면이 이걸 씁니다. 「구글에서 찾은 주소」와 「직접 적은 주소」는
   * 보내기 직전에 사람이 눈으로 대조할 재료가 다릅니다 -- 앞은 핀과 함께
   * 한 번에 온 값이라 서로 어긋날 수 없고, 뒤는 어긋날 수 있어서
   * 지도를 한 번 봐야 합니다.
   *
   * 서버로는 안 갑니다. readPlaceRow가 저장할 칸을 따로 고릅니다.
   */
  addressFromSearch?: boolean;
  /**
   * 주소와 핀 중 어느 쪽이 나중에 정해졌는지. 핀이 나중이면 참입니다.
   *
   * 둘이 맞는지는 아무도 확인해줄 수 없습니다. 서버는 주소 문자열과 좌표를
   * 받을 뿐이라 지오코딩을 하지 않는 한 모르고, 그건 제출마다 요금과 지연과
   * 새 실패 경로를 만듭니다. 그래서 사람이 본 마지막 순서를 기억합니다.
   *
   * 검색은 주소와 핀을 함께 씁니다. 지도를 밀거나 「내 위치」를 누르는 것은
   * 핀을 지금 놓는 일이고, 주소 칸을 손으로 고치는 것은 주소를 지금 바꾸는
   * 일입니다. 주소가 나중이면 핀은 옛 주소의 자리에 남아 있습니다.
   *
   * 이걸로 막는 사고가 실제로 있었습니다 -- 주소는 Middle Temple Ln인데
   * 핀은 Hyde Park Corner에 있는 채로 다음 단계로 넘어갔습니다.
   *
   * 서버로는 안 갑니다. 화면이 사고를 막는 장치일 뿐이고, 보내는 쪽이
   * 정하는 값이라 서버가 이걸 믿을 이유도 없습니다.
   */
  pinSetAfterAddress?: boolean;
  /** Category.slug. 고르기 전에는 빈 문자열입니다. */
  categorySlug: string;
  /** 한국어 추천 이유. 이 지도가 구글 지도와 다른 지점이 여기입니다. */
  summary: string;
  /**
   * 릴스나 공식 페이지 주소. 선택입니다.
   *
   * 하나만 받습니다. 저장은 배열이지만 폼이 여럿을 묻지는 않습니다 --
   * 붙여넣기 한 번이라 부담이 없는 칸이어도, 빈 상자를 여럿 세우는 순간
   * 채워야 할 것처럼 보입니다.
   */
  link: string;
  /**
   * AttributeDefinition.key를 키로 갖습니다.
   *
   * unknown인 이유는 폼이 정의를 런타임에 읽어 그리기 때문입니다.
   * 어떤 키가 어떤 타입인지는 컴파일 시점에 알 수 없고,
   * validateAttributes가 정의와 대조해 걸러냅니다.
   *
   * "모름"은 키가 없는 것으로 나타냅니다. false(가서 확인했더니 없음)와
   * 구분해야 하므로 undefined를 값으로 넣지 말고 키째로 빼세요.
   */
  attributes: Record<string, unknown>;
}

/** 아무것도 채우지 않은 초안. 폼이 여기서 시작합니다. */
export function emptyDraft(): PlaceDraft {
  return {
    location: null,
    name: '',
    address: '',
    categorySlug: '',
    summary: '',
    link: '',
    attributes: {},
  };
}
