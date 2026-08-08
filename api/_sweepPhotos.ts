/**
 * 대기 버킷에서 지울 사진을 고릅니다.
 *
 * 저장소와도 데이터베이스와도 말하지 않는 순수 함수입니다. 무엇을 지울지가
 * 이 파일 하나에 있고, 서버 없이 전부 확인됩니다. 실제로 지우는 일은
 * 부르는 쪽이 합니다 -- 되돌릴 수 없는 동작이라 판단과 실행을 붙여두면
 * 판단을 시험해 볼 방법이 없어집니다.
 *
 * ---- 왜 쓸어내야 하는가 ----
 *
 * /api/photos는 부를 때마다 대기 버킷에 자리를 하나 내줍니다. 그 자리가
 * 실제로 쓰였는지는 아무도 안 봅니다. 사진을 골랐다가 후기를 안 보내면
 * 파일만 남고, 승인할 때 뺀 사진도 남고, 거절된 후기의 사진도 남습니다.
 *
 * 거절이 사진을 그 자리에서 지우지 않는 것은 일부러입니다. 되돌리기가
 * 있어서, 지워버리면 잘못 누른 판정을 고칠 방법이 사라집니다. 그래서
 * 판정 시점이 아니라 나이로 쓸어냅니다.
 *
 * ---- 두 조건을 모두 봅니다 ----
 *
 * 나이만 보면 관리자가 늦게 처리한 대기 후기의 사진이 승인되기도 전에
 * 사라집니다. 참조만 보면 방금 올렸는데 아직 「보내기」를 안 누른 사진이
 * 사라집니다 -- 올리는 시점과 보내는 시점 사이에는 글을 쓰는 시간만큼
 * 창이 있습니다.
 *
 * 둘 다 만족해야 지웁니다. 어느 쪽이든 확신이 없으면 남기는 편으로
 * 기울입니다. 잘못 남긴 파일은 다음 주에 다시 볼 수 있지만 잘못 지운
 * 사진은 그것으로 끝입니다.
 */

/** 저장소가 알려주는 파일 하나. */
export interface PendingObject {
  /** 버킷 안에서의 전체 경로. 예: 2026-08/uuid.jpg */
  path: string;
  /**
   * 만들어진 시각.
   *
   * 없거나 읽을 수 없으면 나이를 알 수 없고, 나이를 모르면 지우지 않습니다.
   * 저장소가 이 칸을 안 채워 보내는 경우에 전부 지워버리는 것보다
   * 아무것도 안 지우는 쪽이 낫습니다.
   */
  createdAt?: string | null;
}

export interface SweepInput {
  objects: PendingObject[];
  /**
   * 후기 행이 가리키는 경로 전부.
   *
   * 상태를 가리지 않습니다. 대기·거절은 물론 승인된 것까지 담습니다 --
   * 승인은 사진을 공개 버킷으로 옮기지만 그 이동이 반쯤 실패해 대기 쪽에
   * 남는 경우가 있고, 그때 행은 여전히 그 경로를 가리킵니다.
   */
  referenced: ReadonlySet<string>;
  now: Date;
  ageDays: number;
}

/**
 * 한 번에 지우는 최대 개수.
 *
 * 요청 하나의 크기를 묶어두려는 것입니다. 한 번에 다 못 지워도 괜찮습니다 --
 * 남은 것은 다음 실행이 이어서 지웁니다. 크론은 매일 돕니다.
 */
export const MAX_PER_RUN = 1000;

/** 지울 경로. 순서는 오래된 것부터입니다. */
export function pickExpired({ objects, referenced, now, ageDays }: SweepInput): string[] {
  const cutoff = now.getTime() - ageDays * 24 * 60 * 60 * 1000;

  const expired: { path: string; at: number }[] = [];

  for (const object of objects) {
    // 누가 가리키고 있으면 나이와 상관없이 둡니다.
    if (referenced.has(object.path)) continue;

    const at = readTime(object.createdAt);
    if (at === null || at > cutoff) continue;

    expired.push({ path: object.path, at });
  }

  /*
   * 오래된 것부터 지웁니다.
   *
   * 한 번에 다 못 지우는 경우에 어느 것이 남을지가 정해져야 합니다.
   * 순서가 없으면 매번 같은 앞쪽만 지우고 오래된 꼬리가 영영 남을 수
   * 있습니다.
   */
  return expired
    .sort((a, b) => a.at - b.at)
    .slice(0, MAX_PER_RUN)
    .map((item) => item.path);
}

/** 읽을 수 없으면 null. 지어내지 않습니다. */
function readTime(raw: string | null | undefined): number | null {
  if (typeof raw !== 'string' || raw === '') return null;

  const at = Date.parse(raw);
  return Number.isNaN(at) ? null : at;
}

/**
 * 후기 행들이 가리키는 경로를 모읍니다.
 *
 * 행의 photos는 jsonb라 무엇이든 들어 있을 수 있습니다. 모양이 어긋난
 * 원소는 건너뛰되, 건너뛴다고 해서 그 경로가 "안 쓰인다"가 되지는
 * 않습니다 -- 읽지 못한 것은 애초에 지울 후보에도 안 오릅니다.
 */
export function collectReferenced(rows: unknown): Set<string> {
  const paths = new Set<string>();
  if (!Array.isArray(rows)) return paths;

  for (const row of rows) {
    if (typeof row !== 'object' || row === null) continue;

    const photos = (row as { photos?: unknown }).photos;
    if (!Array.isArray(photos)) continue;

    for (const photo of photos) {
      if (typeof photo !== 'object' || photo === null) continue;

      const path = (photo as { path?: unknown }).path;
      if (typeof path === 'string' && path !== '') paths.add(path);
    }
  }

  return paths;
}
