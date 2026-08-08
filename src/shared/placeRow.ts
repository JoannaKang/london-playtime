import type { AttributeValue } from './attributeValue';
import { checkLink, linkKind, type PlaceLink } from './placeLink.js';
import {
  CURRENT_PLACE_SCHEMA_VERSION,
  type Place,
  type PlacePhoto,
  type PlaceStatus,
} from './place.js';

/**
 * 데이터베이스 행을 화면이 쓰는 모양으로 바꿉니다.
 *
 * 두 이름 체계가 만나는 곳입니다. 테이블은 snake_case를 쓰고 화면은
 * camelCase를 씁니다. 이 경계를 한 군데로 모아두지 않으면 `category_slug`와
 * `categorySlug`가 코드 여기저기에 섞여 나타납니다.
 *
 * 관리자 화면(서버 함수를 거쳐 미승인 제출을 읽음)과 지도(브라우저가 승인된
 * 장소를 직접 읽음)가 같은 변환을 씁니다. 두 벌로 짜면 언젠가 어긋나고,
 * 그때 한쪽 화면에서만 속성이 안 보이는 식으로 조용히 틀어집니다.
 *
 * 모양이 어긋난 행은 버립니다. 좌표가 없거나 숫자가 아닌 장소는 지도에 찍을
 * 수 없어서 이 서비스에 존재할 수 없습니다. 반쯤 채워진 것을 통과시키면
 * 화면이 아니라 데이터가 고장 납니다.
 */

/** Place에 관리자만 보는 값을 더한 것. 공개 조회에는 이 컬럼들을 담지 않습니다. */
export interface PlaceRecord extends Place {
  /** 제출 시점의 좌표를 거꾸로 주소로 바꾼 값. 승인 화면이 대조에 씁니다. */
  geocodedAddress?: string;
  /** 'spam' | 'duplicate' | 'thin' | 'retired' */
  reviewNote?: string;
  reviewedAt?: string;
}

const STATUSES: PlaceStatus[] = ['pending', 'approved', 'rejected'];

export function toPlaceRecord(raw: unknown): PlaceRecord | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const row = raw as Record<string, unknown>;

  const id = text(row.id);
  const name = text(row.name);
  const categorySlug = text(row.category_slug);
  const lat = row.lat;
  const lng = row.lng;

  if (!id || !name || !categorySlug) return null;
  // 좌표 없는 장소는 지도에 찍을 수 없습니다. 이 경계는 유연하게 두지 않습니다.
  if (typeof lat !== 'number' || typeof lng !== 'number') return null;
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;

  const status = STATUSES.find((candidate) => candidate === row.status);
  // 화면이 모르는 상태를 통과시키면, 승인되지 않은 것이 승인된 것처럼
  // 다뤄질 수 있습니다.
  if (!status) return null;

  return {
    id,
    schemaVersion:
      typeof row.schema_version === 'number' ? row.schema_version : CURRENT_PLACE_SCHEMA_VERSION,
    name,
    address: text(row.address) ?? '',
    location: { lat, lng },
    categorySlug,
    summary: text(row.summary) ?? '',
    attributes: attributes(row.attributes),
    tags: strings(row.tags),
    photos: photos(row.photos),
    links: toPlaceLinks(row.links),
    status,
    createdAt: text(row.created_at) ?? '',
    updatedAt: text(row.updated_at) ?? '',
    // 컬럼이 없는 데이터베이스에서도 장소는 그려져야 합니다. 확인 시각을
    // 모른다고 지도에서 빠질 이유가 없습니다.
    ...optional('factsCheckedAt', row.facts_checked_at),
    ...optional('geocodedAddress', row.geocoded_address),
    ...optional('reviewNote', row.review_note),
    ...optional('reviewedAt', row.reviewed_at),
  };
}

/** 여러 행을 한 번에. 모양이 어긋난 것은 조용히 빠집니다. */
export function toPlaceRecords(raw: unknown): PlaceRecord[] {
  if (!Array.isArray(raw)) return [];
  return raw.map(toPlaceRecord).filter((record): record is PlaceRecord => record !== null);
}

/** 빈 문자열은 없는 것으로 봅니다. 이름이 ''인 장소는 이름이 없는 것입니다. */
function text(raw: unknown): string | null {
  return typeof raw === 'string' && raw.length > 0 ? raw : null;
}

/**
 * 값이 있을 때만 키를 만듭니다.
 *
 * undefined를 값으로 넣지 않습니다. '없음'과 '모름'을 키의 유무로 나타내는
 * 규칙이 attributes에 있는데, 그 규칙을 다른 곳에서 흐리면 안 됩니다.
 */
function optional(key: string, raw: unknown): Record<string, string> {
  const value = text(raw);
  return value ? { [key]: value } : {};
}

function attributes(raw: unknown): Record<string, AttributeValue> {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return {};
  // 값의 타입은 정의와 대조해야 알 수 있고, 그건 describeAttribute가 합니다.
  return raw as Record<string, AttributeValue>;
}

function strings(raw: unknown): string[] {
  return Array.isArray(raw) ? raw.filter((item): item is string => typeof item === 'string') : [];
}

function photos(raw: unknown): PlacePhoto[] {
  if (!Array.isArray(raw)) return [];

  return raw.flatMap((item) => {
    if (typeof item !== 'object' || item === null) return [];
    const { url, alt } = item as { url?: unknown; alt?: unknown };
    const source = text(url);
    // 주소 없는 사진은 그릴 수 없습니다. 대체 문구는 없으면 빈 값으로 둡니다.
    return source ? [{ url: source, alt: typeof alt === 'string' ? alt : '' }] : [];
  });
}

/**
 * 링크 목록.
 *
 * url이 없는 원소는 버립니다. 그릴 수 없는 것을 남기면 시트에 빈 카드가
 * 하나 서 있게 됩니다. kind는 저장할 때 정해두지만, 못 믿을 값이 오면
 * 호스트로 다시 판단합니다 -- 화면이 'video'를 믿고 재생 표시를 얹는데
 * 그게 카운슬 사이트면 눌러도 영상이 없습니다.
 *
 * ---- 주소를 여기서 한 번 더 봅니다 ----
 *
 * 저장할 때 이미 readLink가 걸렀습니다. 그런데 이 함수가 읽는 것은 사용자가
 * 보낸 값이 아니라 **데이터베이스에 있는 값**이고, 그 사이에 쓰기 경로를
 * 안 지나는 길이 여럿 있습니다 -- 대시보드에서 한 줄 고치는 것, 가져오기
 * 스크립트, 앞으로 생길 다른 경로.
 *
 * 그리고 여기서 나온 값은 곧장 시트의 a 태그 href로 들어갑니다.
 * `javascript:`가 한 번이라도 들어오면 누르는 사람의 브라우저에서 실행됩니다.
 * 방어선이 쓰기 경로 하나뿐이면 그 하나가 뚫린 날이 곧 사고 난 날입니다.
 */
export function toPlaceLinks(raw: unknown): PlaceLink[] {
  if (!Array.isArray(raw)) return [];

  return raw.flatMap((item) => {
    if (typeof item !== 'object' || item === null) return [];
    const { url, kind, thumbPath, title } = item as Record<string, unknown>;

    const source = text(url);
    // 그릴 수 없는 것보다 안 그리는 편이 낫습니다. 카드 하나가 비는 것과
    // 누르면 코드가 도는 것 중에는 비교할 것이 없습니다.
    if (!source || checkLink(source)) return [];

    const path = text(thumbPath);
    const caption = text(title);

    return [
      {
        url: source,
        kind: kind === 'video' || kind === 'page' ? kind : linkKind(source),
        ...(path ? { thumbPath: path } : {}),
        ...(caption ? { title: caption } : {}),
      },
    ];
  });
}
