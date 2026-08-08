import { RETENTION_DAYS } from '../src/shared/retention.js';

/**
 * 보관 기간이 지난 제출을 지웁니다.
 *
 * 개인정보처리방침이 한 약속을 지키는 코드입니다. /privacy에 이렇게 적혀
 * 있습니다.
 *
 *   승인되지 않은 제출 — 90일 뒤 삭제
 *
 * 그 90이라는 숫자는 src/shared/retention.ts에 한 번만 적혀 있고, 방침과
 * 이 코드가 같은 것을 읽습니다. 숫자가 한 개면 어긋날 자리가 없습니다.
 *
 * **저 문장이 이 파일의 명세입니다.** 숫자나 대상을 바꾸려면 방침을 먼저
 * 고치세요. 반대 방향으로 어긋나면 대외로 한 약속을 코드가 어기는 상태가
 * 됩니다.
 *
 * ---- 「승인되지 않은」에 대기 중도 들어갑니다 ----
 *
 * 거절된 것만 지우는 것이 아닙니다. 90일 동안 아무도 안 본 제출은 잊힌
 * 것이고, 잊힌 남의 글을 계속 들고 있을 근거가 없습니다. 관리자가 오래
 * 자리를 비우면 대기 줄이 조용히 짧아지는데, 그건 부작용이 아니라 약속의
 * 내용입니다.
 *
 * ---- 시계는 하나입니다 ----
 *
 * 판정 시각이 아니라 받은 시각(created_at)을 봅니다. 보관 기간은 "언제
 * 결정했나"가 아니라 "언제 받았나"부터 세는 것이고, 대기 중인 행에는
 * 판정 시각이 아예 없습니다. 갈래를 만들면 그 갈래마다 다른 날 지워집니다.
 */

export { RETENTION_DAYS } from '../src/shared/retention.js';

/**
 * 지울 대상 테이블.
 *
 * places를 지우면 그 장소의 후기와 정정도 함께 사라집니다(on delete
 * cascade). 승인됐던 장소를 나중에 내린 경우 그 아래 승인된 후기까지
 * 딸려가는데, 지도에 없는 장소의 후기는 어차피 아무 데도 안 보입니다.
 */
export const PURGE_TABLES = ['places', 'place_reviews', 'place_edits'] as const;

export type PurgeTable = (typeof PURGE_TABLES)[number];

export interface PurgeDeps {
  /** 조건에 맞는 행을 지우고 몇 개가 지워졌는지 돌려줍니다. */
  remove: (
    table: PurgeTable,
    query: string,
  ) => Promise<{ ok: true; removed: number } | { ok: false; detail: string }>;
  now: Date;
  log?: (detail: string) => void;
}

export interface PurgeOutcome {
  ok: boolean;
  /** 테이블마다 몇 줄을 지웠는지. */
  removed: Record<string, number>;
}

/**
 * 지울 행을 고르는 조건.
 *
 * 두 조건이 **모두** 들어가야 합니다. 조건 없는 DELETE는 테이블을 통째로
 * 비웁니다 -- PostgREST는 그것을 막아주지 않습니다. 그래서 조건을 부르는
 * 쪽마다 조립하지 않고 여기 한 곳에서만 만듭니다.
 */
export function purgeQuery(now: Date, days: number = RETENTION_DAYS): string {
  const cutoff = new Date(now.getTime() - days * 24 * 60 * 60 * 1000).toISOString();

  return `status=neq.approved&created_at=lt.${encodeURIComponent(cutoff)}`;
}

/**
 * 테이블 셋을 차례로 훑습니다.
 *
 * 하나가 실패해도 나머지는 계속합니다. 셋은 서로를 안 기다리고, 하나가
 * 막혔다고 나머지 약속까지 못 지킬 이유가 없습니다.
 */
export async function purgeOld(deps: PurgeDeps): Promise<PurgeOutcome> {
  const query = purgeQuery(deps.now);
  const removed: Record<string, number> = {};
  let ok = true;

  for (const table of PURGE_TABLES) {
    const result = await deps.remove(table, query);

    if (!result.ok) {
      deps.log?.(`${table} 삭제 실패: ${result.detail}`);
      ok = false;
      continue;
    }

    removed[table] = result.removed;
  }

  return { ok, removed };
}
