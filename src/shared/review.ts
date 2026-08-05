import type { PlacePhoto, PlaceStatus } from './place.js';

/**
 * 방문 후기 문서.
 *
 * 장소의 추천 이유(summary)와 일부러 다른 것으로 둡니다. 추천 이유는 등록한
 * 사람이 쓴 "여기가 어떤 곳인가"의 답이고, 후기는 그 뒤에 다녀온 사람들의
 * 목격담입니다. 같은 자루에 담으면 첫 글이 목록 맨 아래로 밀립니다.
 *
 * 익명이라 작성자 자리가 없습니다. 만들지도 마세요 — "부모 A" 같은 가짜
 * 식별자는 없는 사람을 있는 것처럼 만들고, 같은 라벨이 다른 사람에게
 * 재사용되는 순간 거짓이 됩니다. 날짜 하나면 충분합니다.
 */
export interface PlaceReview {
  id: string;
  /** 어느 장소의 후기인지. places.id를 가리킵니다. */
  placeId: string;
  /** 한국어 본문. 10~300자입니다. */
  body: string;
  /** 최대 두 장. 없을 수 있습니다. */
  photos: PlacePhoto[];
  status: PlaceStatus;
  createdAt: string;
}

const STATUSES: PlaceStatus[] = ['pending', 'approved', 'rejected'];

/**
 * 데이터베이스 행을 화면이 쓰는 모양으로 바꿉니다.
 *
 * placeRow.ts와 같은 자리입니다. 모양이 어긋난 행은 조용히 버립니다.
 * 반쯤 채워진 것을 통과시키면 화면이 아니라 데이터가 고장 납니다.
 */
export function toReview(raw: unknown): PlaceReview | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const row = raw as Record<string, unknown>;

  const id = text(row.id);
  const placeId = text(row.place_id);
  const body = text(row.body);

  // 셋 중 하나라도 없으면 화면에 그릴 수 없는 행입니다. 본문 없는 후기는
  // 사진이 있어도 무엇을 말하려는지 알 수 없습니다.
  if (!id || !placeId || !body) return null;

  const status = STATUSES.find((candidate) => candidate === row.status);
  // 화면이 모르는 상태를 통과시키면 승인되지 않은 글이 승인된 것처럼 다뤄집니다.
  if (!status) return null;

  return {
    id,
    placeId,
    body,
    photos: photos(row.photos),
    status,
    createdAt: text(row.created_at) ?? '',
  };
}

/** 여러 행을 한 번에. 모양이 어긋난 것은 조용히 빠집니다. */
export function toReviews(raw: unknown): PlaceReview[] {
  if (!Array.isArray(raw)) return [];
  return raw.map(toReview).filter((review): review is PlaceReview => review !== null);
}

/** 빈 문자열은 없는 것으로 봅니다. 본문이 ''인 후기는 본문이 없는 것입니다. */
function text(raw: unknown): string | null {
  return typeof raw === 'string' && raw.length > 0 ? raw : null;
}

function photos(raw: unknown): PlacePhoto[] {
  if (!Array.isArray(raw)) return [];

  return raw.flatMap((item) => {
    if (typeof item !== 'object' || item === null) return [];
    const { url, alt, width, height } = item as Record<string, unknown>;

    // 주소 없는 사진은 그릴 수 없습니다.
    const source = text(url);
    if (!source) return [];

    return [
      {
        url: source,
        alt: typeof alt === 'string' ? alt : '',
        // 크기를 아는 사진만 담습니다. 브라우저가 내려받기 전에 자리를 잡아야
        // 사진이 뜨는 순간 아래 글이 밀리지 않습니다. 틀린 값으로 자리를
        // 잡느니 안 잡는 편이 낫습니다.
        ...size('width', width),
        ...size('height', height),
      },
    ];
  });
}

function size(key: 'width' | 'height', raw: unknown): Record<string, number> {
  if (typeof raw !== 'number' || !Number.isFinite(raw) || raw <= 0) return {};
  return { [key]: raw };
}
