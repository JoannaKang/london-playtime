import { checkProse, MAX_PROSE } from '../src/shared/proseText.js';
import type { InsertResult } from './_supabase';

/**
 * 방문 후기 한 건을 받아 저장할지 정합니다.
 *
 * 요청과 응답의 모양을 모르는 순수 함수입니다. _submitPlace와 같은 자리이고
 * 같은 이유로 그렇게 둡니다 — Vercel의 핸들러 서명이 바뀌어도 이 파일은
 * 그대로이고, 테스트에서 서버를 띄우지 않아도 전부 확인됩니다.
 *
 * 화면이 이미 검증했지만 여기서 다시 합니다. 익명 제출은 적대적 입력이고,
 * 폼을 거치지 않고 curl로 바로 때리는 길이 언제나 열려 있습니다.
 *
 * status는 클라이언트가 정하지 못합니다. 보내는 값에 그 자리를 만들지 않고,
 * 저장은 항상 승인 대기로 들어갑니다.
 */

/** 데이터베이스에 넣을 모양. status와 시각은 DB 기본값이 정합니다. */
export interface ReviewRow {
  place_id: string;
  body: string;
}

export interface SubmitReviewResponse {
  status: number;
  body: { message: string };
}

export interface SubmitReviewDeps {
  insert: (row: ReviewRow) => Promise<InsertResult>;
  /** 실패 사유를 남깁니다. 사용자에게는 보내지 않습니다. */
  log?: (detail: string) => void;
}

export async function handleSubmitReview(
  raw: unknown,
  deps: SubmitReviewDeps,
): Promise<SubmitReviewResponse> {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return bad('보낸 내용을 읽지 못했어요.');
  }

  const input = raw as Record<string, unknown>;
  const placeId = typeof input.placeId === 'string' ? input.placeId.trim() : '';
  // 앞뒤 공백은 여기서 텁니다. 검사한 값과 저장하는 값이 같아야 합니다.
  const body = typeof input.body === 'string' ? input.body.trim() : '';

  /*
   * 어느 장소의 후기인지 모르면 붙일 자리가 없습니다.
   *
   * 그 장소가 실제로 있는지는 데이터베이스가 봅니다. 외래키가 걸려 있어서
   * 없는 id로는 저장 자체가 안 됩니다. 여기서 미리 조회하면 제출마다 왕복이
   * 한 번 더 늘어나는데, 막아주는 것은 이미 막혀 있는 것뿐입니다.
   */
  if (!placeId) return bad('어느 장소인지 알 수 없어요.');

  const problem = checkProse(body);
  if (problem === 'empty') return bad('다녀와서 알게 된 걸 한 줄 남겨주세요.');
  if (problem === 'short') return bad('조금만 더 적어주세요. 다른 부모가 갈지 말지 정하는 근거가 돼요.');
  if (problem === 'long') return bad(`너무 길어요. ${MAX_PROSE}자까지 돼요.`);
  if (problem === 'link') return bad('후기에는 링크를 넣을 수 없어요.');

  const result = await deps.insert({ place_id: placeId, body });

  if (!result.ok) {
    deps.log?.(result.detail);
    /*
     * 사유를 그대로 전하지 않습니다. 컬럼 이름이나 제약 조건 이름이 들어
     * 있어서 데이터베이스 구조를 알려주게 됩니다. 없는 장소에 보낸 경우도
     * 여기로 오는데, 그 사실을 알려주면 어떤 id가 있는지 하나씩 떠볼 수
     * 있는 창구가 됩니다.
     */
    return { status: 502, body: { message: '보내지 못했어요. 잠시 뒤 다시 보내주세요.' } };
  }

  return { status: 201, body: { message: '보냈어요.' } };
}

function bad(message: string): SubmitReviewResponse {
  return { status: 400, body: { message } };
}
