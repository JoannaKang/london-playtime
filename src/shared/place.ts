/**
 * 장소 문서 구조.
 *
 * 필드를 두 영역으로 나눕니다.
 *
 *   고정 코어 — 지도가 동작하는 데 반드시 필요한 값. 강타입으로 고정합니다.
 *   유연 확장 — 운영하면서 피드백에 따라 늘어날 값. 키를 코드에 박지 않습니다.
 *
 * 전부 유연하게 만들면 타입 안전성이 사라져 오히려 손해입니다.
 * 좌표 없는 장소는 지도에 찍을 수 없으므로 코어는 코어로 남깁니다.
 */

import type { AttributeValue } from './attributeValue';
import type { PlaceLink } from './placeLink';

export type PlaceStatus = 'pending' | 'approved' | 'rejected';

export interface Coordinates {
  lat: number;
  lng: number;
}

export interface PlacePhoto {
  url: string;
  /** 접근성을 위한 한국어 설명. */
  alt: string;
  /**
   * 원본 픽셀 크기. 모르면 없습니다.
   *
   * img에 그대로 넘겨 브라우저가 내려받기 전에 자리를 잡게 합니다. 없으면
   * 사진이 뜨는 순간 아래 글이 밀립니다.
   *
   * 선택 필드로 더하므로 CURRENT_PLACE_SCHEMA_VERSION은 올리지 않습니다.
   * 지금까지 photos는 어느 장소에서도 빈 배열이라 옮길 문서가 없습니다.
   * 마이그레이션이 없는데 버전을 올리면, 있지도 않은 이주 경로를 찾게 됩니다.
   */
  width?: number;
  height?: number;
}

export interface Place {
  id: string;
  /** 문서 구조가 바뀌었을 때 마이그레이션 대상을 식별하기 위한 값. */
  schemaVersion: number;

  // ---- 고정 코어 ----
  /** 영문 원본. 구글맵 검색·길찾기와 일치해야 합니다. */
  name: string;
  /** 영문 원본. */
  address: string;
  location: Coordinates;
  /** taxonomy의 Category.slug를 참조합니다. 값을 코드에 하드코딩하지 마세요. */
  categorySlug: string;
  /** 한국어 추천 이유. */
  summary: string;

  // ---- 유연 확장 ----
  /** AttributeDefinition.key를 키로 갖습니다. 정의에 없는 키는 저장되지 않습니다. */
  attributes: Record<string, AttributeValue>;
  /** 정의 없이 자유롭게 붙이는 꼬리표. 나중에 정식 속성으로 승격될 수 있습니다. */
  tags: string[];

  photos: PlacePhoto[];
  /**
   * 릴스나 공식 페이지 주소.
   *
   * 선택입니다. 09_links.sql을 아직 안 돌린 데이터베이스가 있을 수 있어
   * 없을 수도 있습니다 -- facts_checked_at과 같은 사정입니다. 읽는 쪽은
   * `place.links ?? []`로 받으세요.
   *
   * 선택 필드로 더하므로 CURRENT_PLACE_SCHEMA_VERSION은 올리지 않습니다.
   * 지금 있는 모든 장소는 링크가 없는 상태로 그대로 맞아서 옮길 문서가
   * 없습니다. photos.width를 더할 때와 같은 판단입니다.
   */
  links?: PlaceLink[];
  status: PlaceStatus;
  createdAt: string;
  updatedAt: string;

  /**
   * 시설 정보를 마지막으로 확인한 때.
   *
   * updatedAt과 다릅니다. updatedAt은 이 행의 어느 칸이든 바뀌면 움직이는
   * 기계의 시각이고(관리자가 승인만 눌러도 움직입니다), 이건 "누군가 실제로
   * 가보고 이 목록이 맞다고 했다"는 사람의 시각입니다.
   *
   * 장소당 하나입니다. 속성별로 두면 정확하긴 하지만 여덟 줄 옆에 날짜가
   * 여덟 개 붙고, 아무도 안 읽습니다. 그래서 화면 문구도 "전부 확인됨"이
   * 아니라 "마지막 확인"입니다.
   *
   * 아직 07_facts_checked.sql을 안 돌린 데이터베이스가 있을 수 있어
   * 없을 수도 있습니다.
   */
  factsCheckedAt?: string;
}

export const CURRENT_PLACE_SCHEMA_VERSION = 1;
