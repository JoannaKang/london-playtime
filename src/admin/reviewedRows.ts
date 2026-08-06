import type { PlaceRecord } from '../shared/placeRow';
import type { QueuedEdit } from '../shared/placeEditRow';
import type { QueuedReview } from '../shared/review';
import type { ReviewedRow } from './ReviewedList';

/**
 * 처리한 것 세 종류를 한 목록 모양으로 옮깁니다.
 *
 * 화면이 세 갈래 if를 갖지 않게 하려고 여기서 다 흡수합니다. 훑는 사람에게
 * 필요한 것은 어차피 같습니다 -- 무엇을, 언제, 어떻게.
 *
 * ---- 왜 사유를 한국어로 여기서 바꾸나 ----
 *
 * 저장된 값은 spam·wrong 같은 코드입니다. 그걸 그대로 보여주면 훑어보는
 * 사람이 매번 머릿속에서 번역해야 하고, 무엇보다 세 종류가 같은 코드에
 * 다른 뜻을 담고 있습니다 -- thin은 장소에서 "정보가 부족함"이지만 후기에서는
 * "내용이 없음"입니다.
 */

/** 장소를 내릴 때 붙는 사유. 다시 올릴 수 있는 유일한 경우입니다. */
const PLACE_NOTES: Record<string, string> = {
  spam: '광고·스팸',
  duplicate: '이미 있는 곳',
  thin: '정보가 부족함',
  retired: '문 닫음',
};

const REVIEW_NOTES: Record<string, string> = {
  spam: '광고·스팸',
  person: '사람이 찍혔음',
  thin: '내용이 없음',
  retired: '내려달라고 해서',
};

const EDIT_NOTES: Record<string, string> = {
  spam: '광고·스팸',
  wrong: '사실과 다름',
  stale: '그새 바뀜',
};

/**
 * 판정 결과를 완료형 한 마디로.
 *
 * 사유를 아는 경우에만 뒤에 붙입니다. 모르는 코드가 저장돼 있으면 코드값을
 * 그대로 보여주느니 결과만 말합니다.
 */
function outcome(status: string, note: string | undefined, labels: Record<string, string>): string {
  const done = status === 'approved' ? '올렸어요' : '내렸어요';
  const why = note ? labels[note] : undefined;
  return why ? `${done} · ${why}` : done;
}

export function placeRows(
  places: PlaceRecord[],
  onUndo: (place: PlaceRecord) => void,
  onRetire?: (place: PlaceRecord) => void,
): ReviewedRow[] {
  return places.map((place) => ({
    id: place.id,
    title: place.name,
    outcome: outcome(place.status, place.reviewNote, PLACE_NOTES),
    ...(place.reviewedAt ? { when: place.reviewedAt } : {}),
    /*
     * 장소는 전부 되돌릴 수 있습니다.
     *
     * 승인이든 거절이든 status 한 칸을 되돌리는 일이라 잃는 것이 없습니다.
     * 문 닫았다고 내린 장소를 다시 올리는 길도 여기입니다 -- 그것 말고는
     * 데이터베이스를 직접 고치는 수밖에 없습니다.
     */
    onUndo: () => onUndo(place),
    /*
     * 내리기는 올라간 것에만 붙습니다.
     *
     * 이미 내려간 장소에 이 버튼을 두면 눌러도 아무 일이 없거나, 서버가
     * "네가 본 상태가 아니다"로 답합니다. 둘 다 무엇이 잘못됐는지 알 수
     * 없는 답입니다.
     */
    ...(onRetire && place.status === 'approved' ? { onRetire: () => onRetire(place) } : {}),
  }));
}

export function reviewRows(
  reviews: QueuedReview[],
  onUndo: (review: QueuedReview) => void,
): ReviewedRow[] {
  return reviews.map((review) => ({
    id: review.id,
    // 장소 이름이 있으면 그것이 훑기 쉽습니다. 없으면 글 첫머리로 알아봅니다.
    title: review.placeName ?? review.body,
    outcome: outcome(review.status, review.reviewNote, REVIEW_NOTES),
    ...(review.reviewedAt ? { when: review.reviewedAt } : {}),
    // 후기 되돌리기는 사진을 대기 버킷으로 되돌리는 일까지 포함합니다.
    // 서버가 그것까지 맡습니다.
    onUndo: () => onUndo(review),
  }));
}

export function editRows(edits: QueuedEdit[]): ReviewedRow[] {
  return edits.map((edit) => ({
    id: edit.id,
    title: edit.place.name ?? edit.placeId,
    outcome: outcome(edit.status, edit.reviewNote, EDIT_NOTES),
    ...(edit.reviewedAt ? { when: edit.reviewedAt } : {}),
    /*
     * 정정에는 되돌리기가 없습니다.
     *
     * 승인이 이미 장소를 고친 뒤라 되돌리려면 예전 값을 되써야 하는데, 그
     * 사이 또 누가 고쳤는지 알 수 없습니다. 잘못 승인한 값은 새 정정으로
     * 고칩니다 -- 그게 이 서비스가 원래 하는 일이기도 합니다.
     *
     * 거절만 되돌릴 수 있게 하는 방법도 있지만, 같은 목록에서 어떤 줄은
     * 되고 어떤 줄은 안 되는 것을 사유까지 읽어야 알 수 있게 됩니다.
     */
  }));
}
