import type { Coordinates } from '../src/shared/place';
import type { PlaceDraft } from '../src/shared/placeDraft';
import { INITIAL_ATTRIBUTES, INITIAL_CATEGORIES } from '../src/shared/taxonomy.js';
import { readLink } from '../src/shared/placeLink.js';
import { validateDraft } from '../src/shared/validateDraft.js';
import type { InsertResult, PlaceRow } from './_supabase';

/**
 * 제출 한 건을 받아 저장할지 정합니다.
 *
 * 요청과 응답의 모양을 모르는 순수 함수입니다. Vercel의 핸들러 서명이 바뀌어도
 * 이 파일은 그대로이고, 테스트에서 서버를 띄우지 않아도 전부 확인됩니다.
 *
 * 화면이 이미 검증했지만 여기서 다시 합니다. 익명 제출은 적대적 입력이고,
 * 폼을 거치지 않고 curl로 바로 때리는 길이 언제나 열려 있습니다. 화면의
 * 검증은 사용자를 돕는 것이지 방어가 아닙니다.
 */

export interface SubmitResponse {
  status: number;
  body: { message: string };
}

export interface SubmitDeps {
  insert: (row: PlaceRow) => Promise<InsertResult>;
  /** 실패 사유를 남깁니다. 사용자에게는 보내지 않습니다. */
  log?: (detail: string) => void;
}

/**
 * 받은 것을 저장할 행으로 바꿉니다. 통과하지 못하면 한국어 사유를 답합니다.
 *
 * 익명 제출과 관리자 직접 등록이 이 함수 하나를 함께 씁니다. 검증을 두 벌로
 * 두면 한쪽만 고쳐지고, 그 한쪽이 검증을 지나지 않고 저장되는 길이 됩니다.
 * 관리자가 보낸 것이라도 우리가 만든 폼을 거쳤다는 보장은 없습니다.
 */
export function readPlaceRow(body: unknown): { ok: true; row: PlaceRow } | { ok: false; message: string } {
  const draft = readDraft(body);
  if (!draft) return { ok: false, message: '보낸 내용을 읽지 못했어요.' };

  /*
   * 카테고리와 속성 정의를 시드에서 읽습니다.
   *
   * 진실의 출처는 원래 DB 문서인데 아직 그 테이블이 없습니다. 정의 테이블이
   * 생기면 이 두 줄이 조회로 바뀝니다. 그때까지는 운영 중에 카테고리를
   * 늘려도 서버가 모르므로, 정의를 바꾸면 배포가 함께 필요합니다.
   */
  const { fieldErrors, attributeErrors, value } = validateDraft(
    draft,
    INITIAL_CATEGORIES,
    INITIAL_ATTRIBUTES,
  );

  if (!value) {
    // 첫 번째 것만 보냅니다. 폼이 이미 칸마다 붙여 보여줬는데도 여기까지
    // 왔다면 폼을 거치지 않은 요청이고, 그쪽에는 목록을 줄 이유가 없습니다.
    const first = Object.values(fieldErrors)[0] ?? attributeErrors[0];
    return { ok: false, message: first ?? '보낸 내용을 확인해주세요.' };
  }

  /*
   * 저장할 모양은 여기서 만듭니다.
   *
   * ValidatedDraft가 문자열을 들고 오는 이유는 그것이 전선 위의 모양이라
   * 서버가 읽는 이름과 같아야 하기 때문입니다. 배열은 테이블의 모양입니다.
   */
  const link = readLink(value.link);

  return {
    ok: true,
    row: {
      name: value.name,
      address: value.address,
      lat: value.location.lat,
      lng: value.location.lng,
      category_slug: value.categorySlug,
      summary: value.summary,
      links: link ? [link] : [],
      attributes: value.attributes,
    },
  };
}

export async function handleSubmit(body: unknown, deps: SubmitDeps): Promise<SubmitResponse> {
  const ready = readPlaceRow(body);
  if (!ready.ok) return bad(ready.message);

  const result = await deps.insert(ready.row);

  if (!result.ok) {
    deps.log?.(result.detail);
    // 사유를 그대로 전하지 않습니다. 컬럼 이름이나 제약 조건 이름이 들어
    // 있어서 데이터베이스 구조를 알려주게 됩니다.
    return { status: 502, body: { message: '저장하지 못했어요. 잠시 뒤 다시 보내주세요.' } };
  }

  return { status: 201, body: { message: '보냈어요.' } };
}

function bad(message: string): SubmitResponse {
  return { status: 400, body: { message } };
}

/**
 * 받은 것을 초안 모양으로 좁힙니다.
 *
 * validateDraft는 문자열이 들어온다고 믿고 trim()을 부릅니다. 화면이 만든
 * 값을 받을 때는 맞는 전제지만, 여기로는 무엇이든 올 수 있습니다. 숫자나
 * null이 그대로 넘어가면 검증이 아니라 예외가 납니다.
 *
 * 모르는 값은 거절하지 않고 빈 값으로 바꿉니다. 그러면 validateDraft가
 * "이름을 적어주세요" 같은 우리 문구로 대답합니다.
 */
function readDraft(body: unknown): PlaceDraft | null {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) return null;

  const raw = body as Record<string, unknown>;
  return {
    location: readCoordinates(raw.location),
    name: readString(raw.name),
    address: readString(raw.address),
    categorySlug: readString(raw.categorySlug),
    summary: readString(raw.summary),
    link: readString(raw.link),
    attributes: readAttributes(raw.attributes),
  };
}

function readString(raw: unknown): string {
  return typeof raw === 'string' ? raw : '';
}

function readCoordinates(raw: unknown): Coordinates | null {
  if (typeof raw !== 'object' || raw === null) return null;

  const { lat, lng } = raw as { lat?: unknown; lng?: unknown };
  // 좌표가 숫자가 아니면 위치를 정하지 않은 것으로 봅니다. NaN을 통과시키면
  // 지도에 찍을 수 없는 장소가 저장됩니다.
  if (typeof lat !== 'number' || typeof lng !== 'number') return null;
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;

  return { lat, lng };
}

function readAttributes(raw: unknown): Record<string, unknown> {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return {};
  // 값은 그대로 넘깁니다. 정의와 대조해 거르는 것은 validateAttributes의 일입니다.
  return raw as Record<string, unknown>;
}
