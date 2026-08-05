import type { AttributeValue } from '../shared/attributeValue';
import { sameValue, type AttributeChanges } from '../shared/placeEdit';

/**
 * 고친 값과 원래 값을 비교해 제안을 만듭니다.
 *
 * 폼은 "지금 올라와 있는 값"으로 시작해서 사용자가 그 위를 고칩니다. 그래서
 * 화면 상태만으로는 무엇을 바꿨는지 알 수 없습니다 -- 원본을 함께 들고 있다가
 * 여기서 빼야 합니다.
 *
 * 이 함수가 있어서 사용자는 from/to라는 개념을 몰라도 됩니다. 화면에서는
 * 그냥 값을 고치고, 무엇이 달라졌는지는 여기가 압니다.
 *
 * ---- 왜 화면에 원본을 남겨두는가 ----
 *
 * from은 제안한 사람이 본 값입니다. 서버가 지금 값을 다시 읽어 넣으면 안
 * 됩니다 -- 폼을 열어둔 사이에 누가 먼저 고쳤을 때, 그 사실이 사라지고
 * 나중 제안이 앞의 것을 조용히 덮어씁니다. 본 값을 그대로 실어 보내야
 * applyAttributeChanges가 "그새 바뀌었다"를 알아볼 수 있습니다.
 */

export function buildChanges(
  original: Record<string, AttributeValue>,
  edited: Record<string, unknown>,
): AttributeChanges {
  const changes: AttributeChanges = {};

  /*
   * 양쪽 키를 다 훑습니다.
   *
   * 한쪽만 보면 지운 것이나 새로 채운 것을 놓칩니다. 원본에만 있으면
   * "모름으로 되돌림"이고 고친 쪽에만 있으면 "비어 있던 것을 채움"인데,
   * 둘 다 제안입니다.
   */
  for (const key of new Set([...Object.keys(original), ...Object.keys(edited)])) {
    const from = original[key] ?? null;
    const to = asValue(edited[key]);

    // 안 건드린 칸입니다. 키 자체를 만들지 않습니다 -- 서버에서 키가 없는
    // 것이 곧 "손대지 않았다"입니다.
    if (sameValue(from, to)) continue;

    changes[key] = { from, to };
  }

  return changes;
}

/**
 * 화면이 들고 있던 값을 좁힙니다. 값이 아니면 null입니다.
 *
 * 폼의 값 묶음은 unknown입니다 -- 저장소에서 되살렸거나 운영 중에 속성
 * 타입이 바뀐 값이 섞일 수 있어서입니다. 그런 값을 그대로 실어 보내면
 * 서버가 통째로 거절하고, 사용자는 자기가 건드리지도 않은 칸 때문에
 * 제출이 막힙니다.
 *
 * null로 좁히면 그 칸은 "모름"으로 읽힙니다. 원래 값도 못 읽는 상태였으니
 * 잃는 것이 없습니다.
 */
function asValue(raw: unknown): AttributeValue | null {
  if (typeof raw === 'string' || typeof raw === 'number' || typeof raw === 'boolean') return raw;

  // 다중 선택입니다. 안에 문자열이 아닌 것이 섞였으면 통째로 못 믿습니다.
  if (Array.isArray(raw) && raw.every((item) => typeof item === 'string')) return raw;

  return null;
}
