import type { Coordinates } from '../src/shared/place.js';
import { validateCore } from '../src/shared/validateDraft.js';
import type { UpdateResult } from './_supabase.js';

/**
 * 관리자가 대기 중인 제출의 이름·주소·추천 이유·핀을 고칩니다.
 *
 * 요청과 응답의 모양을 모르는 순수 함수입니다. 인증은 부르는 쪽이 맡습니다.
 *
 * ---- 왜 판정과 따로 두나 ----
 *
 * handleDecide는 status만 씁니다. 거기에 "본문에 name이 있으면 그것도
 * 바꾸기" 갈래를 넣으면, 장소의 상태를 바꾸는 유일한 문이 내용까지 바꾸는
 * 문이 됩니다. 그러면 그 함수를 고칠 때마다 두 가지를 동시에 따져야
 * 합니다. /api/places와 /api/admin/places를 나눠 둔 것과 같은 판단입니다.
 *
 * ---- 대기 중인 것만 고칩니다 ----
 *
 * 승인된 장소를 고치는 길은 정정 줄(/api/admin/edits) 하나입니다. 두 문이
 * 같은 행을 고치게 두면 어느 쪽이 마지막이었는지 알 방법이 없습니다.
 * 조건은 update에 실어 보내므로, 그 사이 판정이 끝났으면 0행이 바뀝니다.
 *
 * ---- status를 받지 않습니다 ----
 *
 * 고치기와 승인은 다른 동작입니다. 여기서 승인까지 되게 하면 "고쳤으니
 * 맞겠지"로 넘어가는 길이 생기는데, 고친 사람과 승인하는 사람이 같아도
 * (아니 같아서 더욱) 두 번 봐야 합니다.
 */

export interface ReviseResponse {
  status: number;
  body: { message: string };
}

export interface ReviseDeps {
  /**
   * 지금 핀 자리. 대기 중이 아니면 null입니다.
   *
   * 좌표가 움직였는지 알아야 하는데, 화면이 보낸 "옛 좌표"를 믿을 수는
   * 없습니다. 낡은 화면이 보내면 움직인 것을 안 움직였다고 말합니다.
   */
  loadLocation: (id: string) => Promise<Coordinates | null>;
  /** 지금 상태가 from일 때만 바꾸고, 바뀐 행 수를 알려줍니다. */
  update: (id: string, from: string, patch: Record<string, unknown>) => Promise<UpdateResult>;
  log?: (detail: string) => void;
}

export async function handleRevise(body: unknown, deps: ReviseDeps): Promise<ReviseResponse> {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    return bad('보낸 내용을 읽지 못했어요.');
  }

  const raw = body as Record<string, unknown>;
  const id = typeof raw.id === 'string' && raw.id.length > 0 ? raw.id : null;
  if (!id) return bad('보낸 내용을 확인해주세요.');

  /*
   * 등록 폼과 같은 검사입니다.
   *
   * 관리자가 보낸 것이라고 검사를 무르게 하지 않습니다. 여기를 지나간
   * 값은 익명 제출이 지나간 값과 같은 표의 같은 칸에 앉고, 그 뒤로는
   * 어느 문으로 들어왔는지 아무도 구분하지 않습니다.
   */
  const core = validateCore({
    location: readLocation(raw.lat, raw.lng),
    name: readText(raw.name),
    address: readText(raw.address),
    summary: readText(raw.summary),
  });

  // 오류 문구를 그대로 돌려줍니다. 관리자 화면이 칸 옆에 붙입니다.
  const first = Object.values(core.fieldErrors)[0];
  if (!core.value) return bad(first ?? '보낸 내용을 확인해주세요.');

  const before = await deps.loadLocation(id);
  if (!before) return { status: 409, body: { message: '이 건은 이미 처리했어요.' } };

  const patch: Record<string, unknown> = {
    name: core.value.name,
    address: core.value.address,
    summary: core.value.summary,
    lat: core.value.location.lat,
    lng: core.value.location.lng,
  };

  /*
   * 핀이 움직였으면 대조해둔 주소를 비웁니다.
   *
   * geocoded_address는 제출 시점의 좌표를 거꾸로 주소로 바꾼 값입니다.
   * 핀만 옮기고 이 값을 두면, 승인 화면이 새 핀 옆에 옛 자리의 주소를
   * 「핀 자리」라고 적어 놓습니다. 그러면 관리자는 자기가 방금 고친 것을
   * 확인하는 대신, 이제는 없는 자리와 주소를 대조하게 됩니다.
   *
   * 비우면 화면은 "아직 대조하지 못했어요"로 돌아갑니다. 틀린 답보다
   * 모른다는 답이 낫고, 그 상태는 이미 있는 것이라 새로 만들 것도 없습니다.
   */
  if (moved(before, core.value.location)) patch.geocoded_address = null;

  const result = await deps.update(id, 'pending', patch);

  if (!result.ok) {
    deps.log?.(result.detail);
    return { status: 502, body: { message: '저장하지 못했어요. 잠시 뒤 다시 눌러주세요.' } };
  }

  // 조회와 갱신 사이에 판정이 끝났습니다. 실패가 아니라 "네가 본 상태가
  // 아니다"라는 답입니다 -- handleDecide가 409를 쓰는 것과 같은 자리입니다.
  if (result.changed === 0) {
    return { status: 409, body: { message: '이 건은 이미 처리했어요.' } };
  }

  return { status: 200, body: { message: '고쳤어요.' } };
}

/**
 * 좌표가 실제로 달라졌는지.
 *
 * 부동소수를 그대로 비교하면 지도가 돌려준 값이 왕복하면서 마지막
 * 자리가 흔들리는 것만으로 "움직였다"가 됩니다. 1e-7도는 런던에서
 * 1cm 남짓이라 그보다 작은 차이는 같은 자리로 봅니다.
 */
function moved(before: Coordinates, after: Coordinates): boolean {
  return Math.abs(before.lat - after.lat) > 1e-7 || Math.abs(before.lng - after.lng) > 1e-7;
}

/** 문자열이 아닌 것은 빈 문자열로 봅니다. 검사는 validateCore가 합니다. */
function readText(raw: unknown): string {
  return typeof raw === 'string' ? raw : '';
}

/**
 * 좌표 한 쌍. 둘 중 하나라도 유한한 숫자가 아니면 없는 것으로 봅니다.
 *
 * 0으로 메우지 않습니다. lat 0 lng 0은 아프리카 앞바다이고, 서비스 범위
 * 밖이라 결국 걸리기는 하지만 그때 나오는 말이 "런던에서 30km 안의
 * 장소만"입니다. 좌표를 안 보낸 것과 엉뚱한 데 찍은 것은 다른 실수라
 * 다른 말을 들어야 합니다.
 */
function readLocation(lat: unknown, lng: unknown): Coordinates | null {
  if (typeof lat !== 'number' || !Number.isFinite(lat)) return null;
  if (typeof lng !== 'number' || !Number.isFinite(lng)) return null;
  return { lat, lng };
}

function bad(message: string): ReviseResponse {
  return { status: 400, body: { message } };
}
