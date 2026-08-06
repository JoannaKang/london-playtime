import { emptyDraft, type PlaceDraft } from '../shared/placeDraft';

/**
 * 작성 중인 초안을 잠시 맡아둡니다.
 *
 * 이 폼은 이동 중에, 한 손으로, 모바일 데이터로 채워집니다. 전화가 오거나
 * 지하로 들어가거나 실수로 뒤로 가기를 누르는 일이 실제로 일어납니다.
 * 그때 적은 것이 사라지면 그 사람은 다시 쓰지 않습니다.
 *
 * localStorage가 아니라 sessionStorage인 이유는 이것이 미완성 초안이기
 * 때문입니다. 반년 뒤에 앱을 열었을 때 옛날에 적다 만 카페 이름이 떠 있으면
 * 그건 복구가 아니라 잔해입니다. 탭을 닫으면 같이 사라지는 편이 맞습니다.
 *
 * 저장된 값은 믿지 않습니다. 사용자가 직접 고칠 수 있는 자리이기도 하고,
 * 우리가 초안 모양을 바꾼 뒤 옛 값이 남아 있을 수도 있습니다. 읽을 때
 * 한 조각씩 확인해서 말이 되는 것만 살립니다.
 */

const KEY = 'london-playtime:draft';

export function readDraft(storage: Storage): PlaceDraft {
  const base = emptyDraft();

  try {
    const raw = storage.getItem(KEY);
    if (!raw) return base;

    const saved: unknown = JSON.parse(raw);
    if (!isRecord(saved)) return base;

    return {
      location: readLocation(saved.location),
      name: readString(saved.name),
      address: readString(saved.address),
      categorySlug: readString(saved.categorySlug),
      summary: readString(saved.summary),
      link: readString(saved.link),
      // 속성은 여기서 값까지 따지지 않습니다. 정의를 알아야 판단할 수 있고,
      // 그 판단은 제출할 때 validateAttributes가 어차피 다시 합니다.
      attributes: isRecord(saved.attributes) ? saved.attributes : {},
    };
  } catch {
    // 깨진 JSON이거나 저장소 자체를 못 읽는 경우입니다. 빈 초안으로 시작하는
    // 것이 폼이 안 뜨는 것보다 낫습니다.
    return base;
  }
}

export function writeDraft(storage: Storage, draft: PlaceDraft): void {
  try {
    storage.setItem(KEY, JSON.stringify(draft));
  } catch {
    // 사파리 시크릿 모드나 저장 공간이 꽉 찬 경우 setItem이 예외를 던집니다.
    // 보존은 편의 기능이라, 여기서 폼을 멈추면 본말이 뒤집힙니다.
  }
}

export function clearDraft(storage: Storage): void {
  try {
    storage.removeItem(KEY);
  } catch {
    // 위와 같습니다.
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readString(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function readLocation(value: unknown): PlaceDraft['location'] {
  if (!isRecord(value)) return null;
  const { lat, lng } = value;

  // 좌표가 반쯤 깨진 채로 살아나면 지도에 엉뚱한 핀이 서고, 사용자는 자기가
  // 놓은 자리라고 믿습니다. 온전하지 않으면 아예 없는 것으로 봅니다.
  if (typeof lat !== 'number' || typeof lng !== 'number') return null;
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;

  return { lat, lng };
}
