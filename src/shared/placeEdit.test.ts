import type { AttributeValue } from './attributeValue';
import { applyAttributeChanges } from './placeEdit';

const current = (values: Record<string, AttributeValue>) => values;

describe('applyAttributeChanges', () => {
  it('손대지 않은 속성은 그대로 둔다', () => {
    const result = applyAttributeChanges(current({ highChair: true, changingTable: true }), {
      changingTable: { from: true, to: false },
    });

    // 이게 이 기능의 전부입니다. 하나 고치자는 제안이 나머지를 건드리면
    // 정정할 때마다 데이터가 깎입니다.
    expect(result.attributes).toEqual({ highChair: true, changingTable: false });
    expect(result.applied).toEqual(['changingTable']);
  });

  it('모름으로 되돌리자는 제안은 키를 지운다', () => {
    const result = applyAttributeChanges(current({ changingTable: true, highChair: true }), {
      changingTable: { from: true, to: null },
    });

    // undefined를 넣어두면 Object.keys에 잡혀 답한 것처럼 세어집니다.
    expect(result.attributes).not.toHaveProperty('changingTable');
    expect(result.attributes).toEqual({ highChair: true });
    expect(result.applied).toEqual(['changingTable']);
  });

  it('지우기와 안 건드리기가 서로 다른 결과를 낸다', () => {
    const before = current({ changingTable: true, highChair: true });

    const cleared = applyAttributeChanges(before, { changingTable: { from: true, to: null } });
    const untouched = applyAttributeChanges(before, {});

    // 전선 위에서 이 둘이 같은 모양이 되면 하나 고치자는 제안이 열 개를
    // 지웁니다. 두 결과가 갈리는 것이 null을 값으로 승격시킨 이유입니다.
    expect(cleared.attributes).not.toEqual(untouched.attributes);
    expect(untouched.attributes).toEqual(before);
  });

  it('비어 있던 속성을 채운다', () => {
    const result = applyAttributeChanges(current({ highChair: true }), {
      changingTable: { from: null, to: true },
    });

    // 가장 값진 정정입니다. 시트에는 모름인 속성의 행이 아예 없어서
    // 이 경로가 없으면 빈칸은 영영 빈칸으로 남습니다.
    expect(result.attributes).toEqual({ highChair: true, changingTable: true });
    expect(result.applied).toEqual(['changingTable']);
  });

  it('false는 값이라서 모름과 다르게 다룬다', () => {
    const result = applyAttributeChanges(current({ changingTable: false }), {
      changingTable: { from: false, to: true },
    });

    // false(가서 봤더니 없음)를 빈 값으로 읽으면 from 대조가 어긋나
    // 멀쩡한 제안이 전부 "그새 바뀐 값"이 됩니다.
    expect(result.attributes).toEqual({ changingTable: true });
    expect(result.stale).toEqual([]);
  });

  it('본 값이 지금 값과 다르면 반영하지 않고 모아둔다', () => {
    const result = applyAttributeChanges(current({ changingTable: false }), {
      changingTable: { from: true, to: null },
    });

    // 그새 누가 먼저 고쳤습니다. 그대로 얹으면 앞사람의 정정이 조용히
    // 사라집니다. 실패가 아니라 관리자가 판단할 일입니다.
    expect(result.attributes).toEqual({ changingTable: false });
    expect(result.stale).toEqual(['changingTable']);
    expect(result.applied).toEqual([]);
  });

  it('한 제안 안에서 어긋난 것만 빼고 나머지는 반영한다', () => {
    const result = applyAttributeChanges(current({ changingTable: false, highChair: true }), {
      changingTable: { from: true, to: null },
      highChair: { from: true, to: false },
    });

    // 한 줄이 어긋났다고 전부 버리면, 관리자는 맞는 줄을 살리려고
    // "대체로 맞으니까" 하고 어긋난 줄까지 통째로 반영하게 됩니다.
    expect(result.applied).toEqual(['highChair']);
    expect(result.stale).toEqual(['changingTable']);
    expect(result.attributes).toEqual({ changingTable: false, highChair: false });
  });

  it('본 값과 바꿀 값이 같으면 조용히 버린다', () => {
    const result = applyAttributeChanges(current({ changingTable: true }), {
      changingTable: { from: true, to: true },
    });

    // 폼에서 골랐다가 되돌린 흔적입니다. 제안이 아니므로 반영 목록에도
    // 어긋남 목록에도 넣지 않습니다.
    expect(result.applied).toEqual([]);
    expect(result.stale).toEqual([]);
    expect(result.attributes).toEqual({ changingTable: true });
  });

  it('다중 선택은 고른 순서를 뜻으로 보지 않는다', () => {
    const result = applyAttributeChanges(current({ facilities: ['sand', 'water'] }), {
      facilities: { from: ['water', 'sand'], to: ['sand'] },
    });

    // 순서를 다르다고 보면 아무것도 안 바꾼 제안이 "그새 바뀐 값"으로
    // 잡혀서, 관리자가 매번 손으로 풀어야 합니다.
    expect(result.stale).toEqual([]);
    expect(result.attributes).toEqual({ facilities: ['sand'] });
  });

  it('다중 선택의 내용이 다르면 어긋난 것으로 본다', () => {
    const result = applyAttributeChanges(current({ facilities: ['sand'] }), {
      facilities: { from: ['sand', 'water'], to: [] },
    });

    expect(result.stale).toEqual(['facilities']);
  });

  it('넘겨받은 값을 자리에서 고치지 않는다', () => {
    const before = current({ changingTable: true });
    applyAttributeChanges(before, { changingTable: { from: true, to: false } });

    // 부르는 쪽이 결과를 저장할지 말지 정할 수 있어야 합니다. 자리에서
    // 고치면 어긋남을 발견하고 되돌리려 해도 원본이 이미 없습니다.
    expect(before).toEqual({ changingTable: true });
  });
});
