import { installMapStub } from './browserMapStub';

/**
 * 대역이 「타일을 다 그렸다」를 알려야 합니다.
 *
 * 첫 화면의 가림막이 이 신호를 보고 걷힙니다. 대역이 핸들러를 버리면
 * **스크린샷 50장이 전부 가림막에 갇힌 채로 찍힙니다** -- 그리고 그건
 * 화면이 깨진 것처럼 보이지 실패로는 안 보입니다. 실제로 이 대역은
 * addListener가 핸들러를 그냥 버리고 있었습니다.
 *
 * 지도 타일 자체는 여기서도 배포에서도 대역으로는 못 봅니다. 이 테스트가
 * 보는 것은 「신호가 오는가」 하나입니다.
 */

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

interface StubGoogle {
  maps: {
    Map: new (div: HTMLElement, options: unknown) => {
      addListener(event: string, handler: () => void): { remove(): void };
    };
  };
}

const makeMap = () => {
  installMapStub();
  const { maps } = (window as unknown as { google: StubGoogle }).google;
  return new maps.Map(document.createElement('div'), {});
};

describe('지도 대역', () => {
  it('타일을 다 그렸다고 알린다', async () => {
    const map = makeMap();
    const seen: string[] = [];

    map.addListener('tilesloaded', () => seen.push('한 번'));
    await tick();

    expect(seen).toEqual(['한 번']);
  });

  it('신호가 지나간 뒤에 들어도 놓치지 않는다', async () => {
    const map = makeMap();
    // 지도를 만든 한참 뒤에 듣기 시작하는 경우입니다.
    await tick();

    const seen: string[] = [];
    map.addListener('tilesloaded', () => seen.push('늦게'));
    await tick();

    /*
     * 이걸 안 챙기면 가림막이 영영 안 걷힙니다. 신호는 한 번뿐이고
     * 그때 아무도 안 듣고 있었으니 다시 올 일이 없습니다.
     */
    expect(seen).toEqual(['늦게']);
  });

  it('그만 듣겠다고 하면 안 부른다', async () => {
    const map = makeMap();
    const seen: string[] = [];

    const handle = map.addListener('tilesloaded', () => seen.push('안 됨'));
    handle.remove();
    await tick();

    expect(seen).toEqual([]);
  });

  it('핀 고르는 화면이 쓰는 이벤트도 받아둔다', async () => {
    const map = makeMap();

    // 여기서 예외가 나면 등록 폼이 통째로 안 그려집니다.
    expect(() => map.addListener('center_changed', () => {})).not.toThrow();
    await tick();
  });
});
