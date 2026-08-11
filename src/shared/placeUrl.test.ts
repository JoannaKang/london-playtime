import {
  matchesPlaceCode,
  placeCode,
  placeCodeFromPath,
  placePath,
  placeShareUrl,
} from './placeUrl';

describe('placeCodeFromPath', () => {
  it('장소 주소에서 id를 꺼낸다', () => {
    expect(placeCodeFromPath('/place/scenery')).toBe('scenery');
  });

  it('끝의 빗금을 무시한다', () => {
    // 메신저가 붙이거나 사람이 옮겨 적으면서 생깁니다. 그것 하나로
    // 못 찾는 장소가 되면 안 됩니다.
    expect(placeCodeFromPath('/place/scenery/')).toBe('scenery');
    expect(placeCodeFromPath('/place/scenery///')).toBe('scenery');
  });

  it('퍼센트 인코딩을 되돌린다', () => {
    expect(placeCodeFromPath('/place/a%2Fb')).toBe('a/b');
  });

  it('장소 주소가 아니면 null이다', () => {
    expect(placeCodeFromPath('/')).toBeNull();
    expect(placeCodeFromPath('/admin')).toBeNull();
    expect(placeCodeFromPath('/privacy')).toBeNull();
    expect(placeCodeFromPath('/places/scenery')).toBeNull();
  });

  it('id가 비어 있으면 null이다', () => {
    expect(placeCodeFromPath('/place')).toBeNull();
    expect(placeCodeFromPath('/place/')).toBeNull();
    expect(placeCodeFromPath('/place//')).toBeNull();
  });

  it('아래로 더 내려가는 주소는 우리 것이 아니다', () => {
    // /place/a/b를 장소 a로 읽으면, 나중에 이 아래에 무엇을 붙이든
    // 전부 a의 시트를 엽니다.
    expect(placeCodeFromPath('/place/a/b')).toBeNull();
  });

  it('반쪽짜리 퍼센트에도 죽지 않는다', () => {
    // 메신저에서 링크가 잘리면 실제로 이런 모양이 옵니다. 여기서 안 잡으면
    // 「못 찾았어요」가 아니라 흰 화면이 됩니다.
    expect(placeCodeFromPath('/place/a%')).toBeNull();
    expect(placeCodeFromPath('/place/%E1%')).toBeNull();
  });
});

describe('placeCode', () => {
  it('uuid는 앞 여덟 자리만 남긴다', () => {
    /*
     * 통째로 실으면 /place/a5c6bac9-9a7c-4594-9b84-59abd17c3b69입니다.
     * 단톡방에서 이 길이는 「누가 보낸 것」이 아니라 「어디서 긁어온 것」으로
     * 읽힙니다.
     */
    expect(placeCode('a5c6bac9-9a7c-4594-9b84-59abd17c3b69')).toBe('a5c6bac9');
  });

  it('붙임표가 없으면 그대로 둔다', () => {
    expect(placeCode('scenery')).toBe('scenery');
  });

  it('붙임표로 시작하면 통째로 둔다', () => {
    // 빈 코드를 만들면 /place/가 되고, 그건 장소 주소가 아닙니다.
    expect(placeCode('-odd')).toBe('-odd');
  });
});

describe('matchesPlaceCode', () => {
  it('짧은 코드가 그 장소를 가리킨다', () => {
    expect(matchesPlaceCode('a5c6bac9-9a7c-4594-9b84-59abd17c3b69', 'a5c6bac9')).toBe(true);
  });

  it('전체 id도 그대로 받는다', () => {
    /*
     * 짧게 줄이기 전에 나간 링크가 이미 단톡방에 돌아다닙니다. 그걸 죽이면
     * 우리가 못 고치는 자리에서 깨집니다.
     */
    const id = 'a5c6bac9-9a7c-4594-9b84-59abd17c3b69';
    expect(matchesPlaceCode(id, id)).toBe(true);
  });

  it('앞부분만 같은 남을 잡지 않는다', () => {
    // 그냥 startsWith로 두면 london이 londonfields까지 잡습니다.
    expect(matchesPlaceCode('londonfields', 'london')).toBe(false);
    expect(matchesPlaceCode('london-fields', 'london')).toBe(true);
  });
});

describe('placePath', () => {
  it('짧은 코드로 경로를 만든다', () => {
    expect(placePath('a5c6bac9-9a7c-4594-9b84-59abd17c3b69')).toBe('/place/a5c6bac9');
  });

  it('빗금이 든 id를 인코딩한다', () => {
    // 안 하면 주소가 한 칸 더 깊어져서 placeCodeFromPath가 못 읽습니다.
    expect(placePath('a/b')).toBe('/place/a%2Fb');
    expect(placeCodeFromPath(placePath('a/b'))).toBe('a/b');
  });
});

describe('placeShareUrl', () => {
  it('origin에 짧은 코드를 붙여 만든다', () => {
    expect(placeShareUrl('a5c6bac9-9a7c-4594-9b84-59abd17c3b69', 'https://londonnadeuri.com')).toBe(
      'https://londonnadeuri.com/place/a5c6bac9',
    );
  });

  it('보던 주소에 달린 것을 가져가지 않는다', () => {
    /*
     * 이 서비스에는 ?debug가 있습니다. location.href를 그대로 이어 붙여
     * 만들면, 디버그로 보던 사람이 단톡방에 던진 링크가 받는 사람 전원을
     * 디버그 모드로 들여보냅니다.
     */
    expect(placeShareUrl('scenery', 'https://londonnadeuri.com/?debug#x')).toBe(
      'https://londonnadeuri.com/place/scenery',
    );
  });
});
