import type { PlaceLink } from '../src/shared/placeLink.js';
import { readPlaceRow } from './_submitPlace.js';
import type { InsertResult, PlaceRow } from './_supabase.js';

/**
 * 관리자가 직접 넣는 장소 한 건. 승인 줄을 건너뜁니다.
 *
 * 요청과 응답의 모양을 모르는 순수 함수입니다. 인증은 부르는 쪽이 맡습니다 --
 * 이 파일은 "관리자임이 이미 확인됐다"를 전제로 씁니다. 그 전제를 지키는
 * 것이 api/admin/places.ts의 일이고, 그것이 이 경로의 유일한 문입니다.
 *
 * ---- 검증은 익명 제출과 똑같이 합니다 ----
 *
 * 관리자가 보냈다고 해서 내용을 믿지 않습니다. 신뢰하는 것은 "이 요청이
 * 관리자에게서 왔다"는 사실 하나뿐이고, 그것이 "보낸 값이 올바르다"를
 * 뜻하지는 않습니다. 좌표 없는 장소는 관리자가 보내도 지도에 못 찍습니다.
 *
 * ---- 썸네일을 여기서 받습니다 ----
 *
 * 승인을 건너뛰므로 승인 시점에 걸어둔 썸네일 수집도 함께 건너뜁니다.
 * 그대로 두면 관리자가 넣은 장소만 링크 카드가 비어 있게 됩니다.
 *
 * 익명 제출에서는 이걸 제출 시점에 하지 않습니다. 아무나 우리 서버로 남의
 * 주소를 열게 하는 길이 되기 때문입니다. 여기서는 주소를 적은 사람이
 * 관리자 본인이라 그 걱정이 없습니다.
 */

export interface AdminSubmitResponse {
  status: number;
  body: { message: string };
}

export interface AdminSubmitDeps {
  insert: (row: PlaceRow, now: string) => Promise<InsertResult>;
  /** 링크에 썸네일을 붙입니다. 남의 서버를 두드리는 일이라 선택입니다. */
  attachThumbs?: (links: PlaceLink[]) => Promise<PlaceLink[]>;
  /** 판정 시각. 테스트에서 고정할 수 있게 받습니다. */
  now?: () => string;
  /** 실패 사유를 남깁니다. 사용자에게는 보내지 않습니다. */
  log?: (detail: string) => void;
}

export async function handleAdminSubmit(
  body: unknown,
  deps: AdminSubmitDeps,
): Promise<AdminSubmitResponse> {
  const ready = readPlaceRow(body);
  if (!ready.ok) return { status: 400, body: { message: ready.message } };

  const row = ready.row;

  /*
   * 썸네일을 못 받아도 등록은 진행합니다.
   *
   * 여기서 멈추면 인스타가 잠깐 느린 날 장소를 하나도 못 넣습니다. 카드가
   * 글자만으로 그려질 뿐 링크는 살아 있습니다.
   */
  if (deps.attachThumbs && row.links.length > 0) {
    try {
      row.links = await deps.attachThumbs(row.links);
    } catch (error) {
      deps.log?.(`썸네일 수집 실패: ${String(error)}`);
    }
  }

  const result = await deps.insert(row, deps.now?.() ?? new Date().toISOString());

  if (!result.ok) {
    deps.log?.(result.detail);
    // 사유를 그대로 전하지 않습니다. 컬럼 이름이나 제약 조건 이름이 들어
    // 있어서 데이터베이스 구조를 알려주게 됩니다.
    return { status: 502, body: { message: '저장하지 못했어요. 잠시 뒤 다시 보내주세요.' } };
  }

  return { status: 201, body: { message: '지도에 올렸어요.' } };
}
