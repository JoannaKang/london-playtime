/**
 * 브라우저 안에서 실행되는 지도 SDK 대역입니다.
 *
 * 스크린샷을 찍으려면 지도 API 키가 있어야 하는데, 개발 환경에는 키가 없고
 * 키를 넣더라도 화면 확인을 위해 유료 호출을 발생시킬 이유가 없습니다.
 * 대신 지도 객체를 흉내 내어 그 위에 얹히는 우리 화면을 전부 그리게 합니다.
 *
 * 지도 타일 자체는 볼 수 없습니다. 그건 실제 배포 화면으로만 확인합니다.
 * 여기서 확인하는 것은 칩·시트·핀 그림처럼 우리가 만든 부분입니다.
 *
 * 이 함수는 페이지 컨텍스트로 통째로 옮겨져 실행되므로
 * 바깥 스코프의 값을 참조하면 안 됩니다.
 */
export function installMapStub(): void {
  const markers: Array<{ options: Record<string, unknown>; listeners: Record<string, () => void> }> =
    [];

  class StubMap {
    constructor(
      readonly div: HTMLElement,
      readonly options: unknown,
    ) {}
    panTo() {}
    panBy() {}
    getDiv() {
      return this.div;
    }

    // 위치를 고르는 핀이 이 둘을 씁니다. 없으면 그 화면이 통째로 예외로 죽어서
    // 정작 보려던 핀 그림을 못 봅니다.
    addListener() {
      return { remove() {} };
    }

    getCenter() {
      return { lat: () => 51.5074, lng: () => -0.1278 };
    }

    setZoom() {}
  }

  class StubMarker {
    static MAX_ZINDEX = 1_000_000;
    readonly listeners: Record<string, () => void> = {};

    constructor(readonly options: Record<string, unknown>) {
      markers.push({ options, listeners: this.listeners });
    }

    addListener(event: string, handler: () => void) {
      this.listeners[event] = handler;
      return { remove: () => {} };
    }

    setMap() {}

    setPosition() {}

    setTitle() {}

    setIcon(icon: unknown) {
      this.options.icon = icon;
    }

    setZIndex() {}
  }

  class StubPoint {
    constructor(
      readonly x: number,
      readonly y: number,
    ) {}
  }

  class StubSize {
    constructor(
      readonly width: number,
      readonly height: number,
    ) {}
  }

  const globals = window as unknown as Record<string, unknown>;
  globals.google = {
    maps: { Map: StubMap, Marker: StubMarker, Point: StubPoint, Size: StubSize },
  };
  // 스크린샷 스크립트가 핀을 눌러보고 그림을 꺼내갈 통로입니다.
  globals.__mapStubMarkers = markers;
}
