import { toPlaceRecords, type PlaceRecord } from '../src/shared/placeRow.js';
import type { SelectResult } from './_supabase.js';

/**
 * 관리자가 볼 줄을 가져옵니다.
 *
 * 요청과 응답의 모양을 모르는 순수 함수입니다. 판단만 담고, 인증과 껍데기는
 * 부르는 쪽이 맡습니다.
 *
 * 두 가지 줄이 있습니다.
 *   pending  — 아직 판단하지 않은 것. 오래 기다린 것부터.
 *   reviewed — 방금 처리한 것. "아까 그거 어디 갔지"에 답하는 자리라 최근순.
 */

/** 한 번에 가져오는 최대 건수. 하루 몇 건이라 이 천장에 닿을 일이 없습니다. */
const LIMIT = 50;

/** 되돌리기 창을 놓쳤을 때 찾아보는 자리라 길 필요가 없습니다. */
const REVIEWED_LIMIT = 20;

export type QueueKind = 'pending' | 'reviewed';

export interface QueueResponse {
  status: number;
  body: {
    places?: PlaceRecord[];
    message?: string;
    /**
     * 관리자가 ?debug를 붙였을 때만 담깁니다.
     *
     * 화면에 아무것도 안 뜰 때, 데이터베이스가 행을 안 준 것인지 우리가 받고
     * 버린 것인지 구분할 방법이 없었습니다. 폰에서는 서버 로그도 볼 수 없어서
     * 화면이 유일한 창구입니다. 관리자만 지나는 문 뒤라 여기 담아도 됩니다.
     */
    debug?: { query: string; received: number; kept: number; first?: unknown };
  };
}

export interface QueueDeps {
  select: (query: string) => Promise<SelectResult>;
  /** 실패 사유를 남깁니다. 관리자에게도 보내지 않습니다. */
  log?: (detail: string) => void;
}

export async function handleQueue(
  kind: QueueKind,
  deps: QueueDeps,
  debug = false,
): Promise<QueueResponse> {
  const query = queryFor(kind);
  const result = await deps.select(query);

  if (!result.ok) {
    deps.log?.(result.detail);
    // 사유를 그대로 전하지 않습니다. 관리자 화면이라도 브라우저에 남고,
    // 컬럼 이름과 제약 조건 이름이 들어 있습니다.
    return { status: 502, body: { message: '목록을 가져오지 못했어요.' } };
  }

  const places = toPlaceRecords(result.rows);
  if (!debug) return { status: 200, body: { places } };

  const received = Array.isArray(result.rows) ? result.rows.length : -1;
  return {
    status: 200,
    body: {
      places,
      // 받은 수와 남은 수가 다르면 우리가 버린 것입니다. 둘 다 0이면
      // 데이터베이스가 애초에 안 준 것이고, 그러면 조회 문자열을 봅니다.
      debug: { query, received, kept: places.length, first: firstRow(result.rows) },
    },
  };
}

/** 첫 행 하나만 봅니다. 어떤 칸이 어떤 모양으로 오는지 알면 충분합니다. */
function firstRow(rows: unknown): unknown {
  return Array.isArray(rows) ? rows[0] : rows;
}

/**
 * 무엇을 어떤 순서로 가져올지.
 *
 * pending은 오래 기다린 것부터입니다. 완료 화면이 제출자에게 "보통 하루
 * 안에요"라고 약속했으니, 가장 오래 기다린 것이 맨 앞에 와야 그 약속이
 * 지켜집니다. 최신순으로 두면 바쁜 날 오래된 것이 영영 뒤로 밀립니다.
 */
function queryFor(kind: QueueKind): string {
  if (kind === 'reviewed') {
    return [
      'status=in.(approved,rejected)',
      'reviewed_at=not.is.null',
      'order=reviewed_at.desc',
      `limit=${REVIEWED_LIMIT}`,
    ].join('&');
  }

  return ['status=eq.pending', 'order=created_at.asc', `limit=${LIMIT}`].join('&');
}

/**
 * 주소에서 받은 값을 줄 이름으로 좁힙니다.
 *
 * 모르는 값은 거절하지 않고 pending으로 봅니다. 이 값은 우리 화면이 만들고,
 * 잘못 왔을 때 오류를 띄우는 것보다 기본 화면을 보여주는 편이 낫습니다.
 */
export function readQueueKind(raw: unknown): QueueKind {
  return raw === 'reviewed' ? 'reviewed' : 'pending';
}
