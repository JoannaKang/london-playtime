import { placeIdFromPath, placePath, placeShareUrl } from './placeUrl';

describe('placeIdFromPath', () => {
  it('장소 주소에서 id를 꺼낸다', () => {
    expect(placeIdFromPath('/place/scenery')).toBe('scenery');
  });

  it('끝의 빗금을 무시한다', () => {
    // 메신저가 붙이거나 사람이 옮겨 적으면서 생깁니다. 그것 하나로
    // 못 찾는 장소가 되면 안 됩니다.
    expect(placeIdFromPath('/place/scenery/')).toBe('scenery');
    expect(placeIdFromPath('/place/scenery///')).toBe('scenery');
  });

  it('퍼센트 인코딩을 되돌린다', () => {
    expect(placeIdFromPath('/place/a%2Fb')).toBe('a/b');
  });

  it('장소 주소가 아니면 null이다', () => {
    expect(placeIdFromPath('/')).toBeNull();
    expect(placeIdFromPath('/admin')).toBeNull();
    expect(placeIdFromPath('/privacy')).toBeNull();
    expect(placeIdFromPath('/places/scenery')).toBeNull();
  });

  it('id가 비어 있으면 null이다', () => {
    expect(placeIdFromPath('/place')).toBeNull();
    expect(placeIdFromPath('/place/')).toBeNull();
    expect(placeIdFromPath('/place//')).toBeNull();
  });

  it('아래로 더 내려가는 주소는 우리 것이 아니다', () => {
    // /place/a/b를 장소 a로 읽으면, 나중에 이 아래에 무엇을 붙이든
    // 전부 a의 시트를 엽니다.
    expect(placeIdFromPath('/place/a/b')).toBeNull();
  });

  it('반쪽짜리 퍼센트에도 죽지 않는다', () => {
    // 메신저에서 링크가 잘리면 실제로 이런 모양이 옵니다. 여기서 안 잡으면
    // 「못 찾았어요」가 아니라 흰 화면이 됩니다.
    expect(placeIdFromPath('/place/a%')).toBeNull();
    expect(placeIdFromPath('/place/%E1%')).toBeNull();
  });
});

describe('placePath', () => {
  it('경로를 만든다', () => {
    expect(placePath('scenery')).toBe('/place/scenery');
  });

  it('빗금이 든 id를 인코딩한다', () => {
    // 안 하면 주소가 한 칸 더 깊어져서 placeIdFromPath가 못 읽습니다.
    expect(placePath('a/b')).toBe('/place/a%2Fb');
    expect(placeIdFromPath(placePath('a/b'))).toBe('a/b');
  });
});

describe('placeShareUrl', () => {
  it('origin에 붙여 전체 주소를 만든다', () => {
    expect(placeShareUrl('scenery', 'https://londonnadeuri.com')).toBe(
      'https://londonnadeuri.com/place/scenery',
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
