/**
 * 데이터베이스를 통째로 한 덩이에 담습니다.
 *
 * 크론이 매일 지웁니다. 조건을 두 겹으로 보고 확신이 없으면 멈추게 해뒀지만,
 * 지우는 코드의 버그는 되돌릴 수가 없습니다. 대시보드에서 delete 한 줄을
 * 잘못 돌리는 쪽이 더 흔하기도 합니다.
 *
 * ---- 요일 일곱 개 ----
 *
 * 파일 이름이 요일이라 여드레째에 지난주 같은 요일을 덮어씁니다. 항상 정확히
 * 일곱 개고, 일주일치 되감기가 생기고, **지울 것이 없습니다.** 날짜로 두면
 * 파일이 무한히 쌓이고 그걸 정리하는 삭제 코드를 또 만들어야 하는데,
 * 백업을 관리하려고 삭제 코드를 하나 더 두는 것은 앞뒤가 바뀐 일입니다.
 *
 * ---- 반쯤 담긴 파일을 쓰지 않습니다 ----
 *
 * 이 파일의 규칙 중 제일 중요한 것입니다. 세 테이블 중 하나라도 못 읽으면
 * **아무것도 안 씁니다.** 반쯤 담긴 파일로 지난주의 멀쩡한 사본을 덮으면,
 * 정작 필요한 날 열어보고 나서야 비어 있다는 것을 알게 됩니다. 백업이
 * 없는 것보다 나쁜 유일한 경우가 **있는 줄 알았는데 없는 것**입니다.
 *
 * 없는 백업은 다른 방법을 찾게 만들지만, 망가진 백업은 찾지도 않게 만듭니다.
 */

/** 스냅샷이 사는 곳. 비공개입니다 -- supabase/12_backups.sql이 만듭니다. */
export const SNAPSHOT_BUCKET = 'backups';

/** 담을 테이블. purgeOld가 지우는 것과 같은 셋입니다. */
export const SNAPSHOT_TABLES = ['places', 'place_reviews', 'place_edits'] as const;

export type SnapshotTable = (typeof SNAPSHOT_TABLES)[number];

/**
 * 테이블 하나에서 읽어올 최대 행 수.
 *
 * 이만큼 돌아오면 "더 있을 수 있다"로 보고 스냅샷을 통째로 거릅니다. 잘린
 * 사본은 반쯤 담긴 파일과 같습니다. 이 수를 넘기면 쪽을 넘겨 읽도록 고쳐야
 * 하고, 그때까지는 안 쓰는 쪽으로 멈춰 섭니다.
 */
export const SNAPSHOT_LIMIT = 5000;

/** 요일 이름. 파일 이름이자 이 설계의 전부입니다. */
const WEEKDAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

export function snapshotPath(now: Date): string {
  return `${WEEKDAYS[now.getUTCDay()]}.json`;
}

export interface SnapshotDeps {
  read: (
    table: SnapshotTable,
  ) => Promise<{ ok: true; rows: unknown } | { ok: false; detail: string }>;
  write: (path: string, body: string) => Promise<{ ok: true } | { ok: false; detail: string }>;
  now: Date;
  log?: (detail: string) => void;
}

export interface SnapshotOutcome {
  ok: boolean;
  /** 쓴 파일 이름. 안 썼으면 없습니다. */
  path?: string;
  /** 테이블마다 몇 줄을 담았는지. */
  rows?: Record<string, number>;
}

export async function takeSnapshot(deps: SnapshotDeps): Promise<SnapshotOutcome> {
  const tables: Record<string, unknown[]> = {};
  const counts: Record<string, number> = {};

  for (const table of SNAPSHOT_TABLES) {
    const found = await deps.read(table);

    if (!found.ok) {
      deps.log?.(`${table} 조회 실패, 스냅샷을 건너뜁니다: ${found.detail}`);
      return { ok: false };
    }

    if (!Array.isArray(found.rows)) {
      deps.log?.(`${table}이 목록이 아닙니다. 스냅샷을 건너뜁니다.`);
      return { ok: false };
    }

    if (found.rows.length >= SNAPSHOT_LIMIT) {
      deps.log?.(`${table}이 한 번에 안 들어옵니다. 스냅샷을 건너뜁니다.`);
      return { ok: false };
    }

    tables[table] = found.rows;
    counts[table] = found.rows.length;
  }

  const path = snapshotPath(deps.now);
  /*
   * 찍은 시각을 함께 담습니다. 파일 이름이 요일뿐이라 이것이 없으면 그
   * 파일이 이번 주 것인지 지난주 것인지 알 방법이 없습니다 -- 쓰기가 며칠
   * 실패해 있었다면 요일만으로는 구분이 안 됩니다.
   */
  const body = JSON.stringify({ takenAt: deps.now.toISOString(), tables });

  const written = await deps.write(path, body);
  if (!written.ok) {
    deps.log?.(`스냅샷 쓰기 실패: ${written.detail}`);
    return { ok: false };
  }

  return { ok: true, path, rows: counts };
}
