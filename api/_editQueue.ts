import { toEdits, type QueuedEdit } from '../src/shared/placeEditRow.js';
import type { SelectResult } from './_supabase';

/**
 * 관리자가 볼 정정 제안 줄을 가져옵니다.
 *
 * _adminQueue, _reviewQueue와 같은 자리이고 같은 규칙입니다. pending은 오래
 * 기다린 것부터, reviewed는 최근 처리한 것부터입니다.
 *
 * 장소 줄·후기 줄과 합치지 않습니다. 셋은 판정할 것이 달라서 카드 모양이
 * 다르고, 한 응답에 섞어 보내면 화면이 무엇이 무엇인지 다시 갈라야 합니다.
 *
 * 여기는 사진이 없어서 후기 줄보다 단순합니다. 서명 주소를 만들 일이 없으니
 * 조회 한 번이면 끝입니다.
 */

const LIMIT = 50;
const REVIEWED_LIMIT = 20;

export type QueueKind = 'pending' | 'reviewed';

export interface EditQueueResponse {
  status: number;
  body: { edits?: QueuedEdit[]; message?: string };
}

export interface EditQueueDeps {
  select: (query: string) => Promise<SelectResult>;
  log?: (detail: string) => void;
}

export async function handleEditQueue(
  kind: QueueKind,
  deps: EditQueueDeps,
): Promise<EditQueueResponse> {
  const result = await deps.select(queryFor(kind));

  if (!result.ok) {
    deps.log?.(result.detail);
    // 사유를 그대로 전하지 않습니다. 관리자 화면이라도 브라우저에 남고,
    // 컬럼 이름과 제약 조건 이름이 들어 있습니다.
    return { status: 502, body: { message: '목록을 가져오지 못했어요.' } };
  }

  return { status: 200, body: { edits: toEdits(result.rows) } };
}

/**
 * 무엇을 어떤 순서로 가져올지.
 *
 * 장소의 지금 값을 함께 가져옵니다. 제안만으로는 판정할 수 없습니다 --
 * "하이체어 있음으로 바꿔주세요"가 맞는 제안인지는 지금 뭐라고 되어 있는지
 * 알아야 갈립니다.
 */
function queryFor(kind: QueueKind): string {
  const columns = [
    'id',
    'place_id',
    'changes',
    'category_slug',
    'closed',
    'confirmed',
    'note',
    // 이 칸을 빠뜨리면 링크만 더하는 제안이 줄에서 통째로 사라집니다.
    // toEdit이 "아무것도 안 바뀌는 제안"으로 보고 버리기 때문입니다.
    'link',
    // 이 둘도 마찬가지입니다. 빠뜨리면 핀만 옮기자는 제안이 줄에서 사라집니다.
    'lat',
    'lng',
    'status',
    'created_at',
    'reviewed_at',
    'review_note',
    'places(name,category_slug,attributes,lat,lng)',
  ].join(',');

  if (kind === 'reviewed') {
    return [
      `select=${columns}`,
      'status=in.(approved,rejected)',
      'reviewed_at=not.is.null',
      'order=reviewed_at.desc',
      `limit=${REVIEWED_LIMIT}`,
    ].join('&');
  }

  // 오래 기다린 것이 앞에 옵니다. 정정은 틀린 정보가 지도에 떠 있는 시간이라
  // 미룰수록 그만큼 누군가 헛걸음합니다.
  return [`select=${columns}`, 'status=eq.pending', 'order=created_at.asc', `limit=${LIMIT}`].join(
    '&',
  );
}

/** 주소에서 받은 값을 줄 이름으로 좁힙니다. 모르는 값은 pending으로 봅니다. */
export function readQueueKind(raw: unknown): QueueKind {
  return raw === 'reviewed' ? 'reviewed' : 'pending';
}
