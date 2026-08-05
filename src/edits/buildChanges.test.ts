import { buildChanges } from './buildChanges';

describe('buildChanges', () => {
  it('안 건드린 칸은 키를 만들지 않는다', () => {
    const changes = buildChanges({ highChair: true }, { highChair: true });

    // 서버에서 키가 없는 것이 곧 "손대지 않았다"입니다. 전부 실어 보내면
    // 관리자 카드가 안 바뀐 줄로 가득 찹니다.
    expect(changes).toEqual({});
  });

  it('바꾼 값은 본 값과 함께 담는다', () => {
    const changes = buildChanges({ strollerIndoor: 'folded' }, { strollerIndoor: 'welcome' });

    /*
     * from이 있어야 폼을 열어둔 사이에 누가 먼저 고쳤을 때 알아볼 수 있습니다.
     * 서버가 지금 값을 다시 읽어 넣으면 그 사실이 사라집니다.
     */
    expect(changes).toEqual({ strollerIndoor: { from: 'folded', to: 'welcome' } });
  });

  it('비어 있던 칸을 채우면 본 값은 null이다', () => {
    const changes = buildChanges({}, { highChair: true });

    expect(changes).toEqual({ highChair: { from: null, to: true } });
  });

  it('모름으로 되돌리면 바꾸자는 값이 null이다', () => {
    const changes = buildChanges({ highChair: true }, {});

    // 키를 빼는 것으로 표현하면 JSON을 지나며 "안 건드림"이 됩니다.
    // null은 그래서 값입니다.
    expect(changes).toEqual({ highChair: { from: true, to: null } });
  });

  it('여러 칸을 고쳐도 바뀐 것만 담는다', () => {
    const changes = buildChanges(
      { highChair: true, kidsMenu: false, strollerIndoor: 'folded' },
      { highChair: true, kidsMenu: true, strollerIndoor: 'folded' },
    );

    expect(changes).toEqual({ kidsMenu: { from: false, to: true } });
  });

  it('다중 선택은 순서가 달라도 같은 값으로 본다', () => {
    const changes = buildChanges(
      { ageBands: ['baby', 'toddler'] },
      { ageBands: ['toddler', 'baby'] },
    );

    // 고른 순서는 뜻이 아닙니다. 다르다고 보면 아무것도 안 바꾼 제안이
    // 관리자에게 올라갑니다.
    expect(changes).toEqual({});
  });

  it('다중 선택에서 하나를 빼면 제안이다', () => {
    const changes = buildChanges({ ageBands: ['baby', 'toddler'] }, { ageBands: ['baby'] });

    expect(changes).toEqual({ ageBands: { from: ['baby', 'toddler'], to: ['baby'] } });
  });

  it('읽을 수 없는 값은 모름으로 본다', () => {
    const changes = buildChanges({ highChair: true }, { highChair: { 이상한: '묶음' } });

    /*
     * 운영 중에 속성 타입이 바뀌었거나 저장소에서 이상한 값이 되살아난
     * 경우입니다. 그대로 실어 보내면 서버가 통째로 거절해서, 사용자는
     * 건드리지도 않은 칸 때문에 제출이 막힙니다.
     */
    expect(changes).toEqual({ highChair: { from: true, to: null } });
  });

  it('문자열이 아닌 것이 섞인 목록은 믿지 않는다', () => {
    const changes = buildChanges({ ageBands: ['baby'] }, { ageBands: ['baby', 42] });

    expect(changes).toEqual({ ageBands: { from: ['baby'], to: null } });
  });

  it('화면이 안 그린 속성은 건드리지 않는다', () => {
    /*
     * 이 카테고리에 안 맞는 속성이 장소에 남아 있을 수 있습니다. 운영 중에
     * 정의가 바뀌면 생기는 일입니다. 폼은 그런 칸을 그리지 않지만, 시작
     * 값에는 그대로 들어 있어야 합니다 -- 빠지면 "지워주세요"라는 제안이
     * 되어 관리자가 승인하는 순간 조용히 사라집니다.
     */
    const original = { highChair: true, 옛속성: 'x' };
    const changes = buildChanges(original, { ...original, highChair: false });

    expect(changes).toEqual({ highChair: { from: true, to: false } });
  });

  it('원본을 건드리지 않는다', () => {
    const original = { highChair: true };

    buildChanges(original, { highChair: false });

    expect(original).toEqual({ highChair: true });
  });
});
