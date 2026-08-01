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

export type PlaceStatus = 'pending' | 'approved' | 'rejected';

export interface Coordinates {
  lat: number;
  lng: number;
}

export interface PlacePhoto {
  url: string;
  /** 접근성을 위한 한국어 설명. */
  alt: string;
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
  status: PlaceStatus;
  createdAt: string;
  updatedAt: string;
}

export const CURRENT_PLACE_SCHEMA_VERSION = 1;
