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
    readonly listeners: Record<string, Array<() => void>> = {};
    /**
     * 타일을 다 그렸다고 이미 알렸는지.
     *
     * 이 대역에는 타일이 없어서 만들자마자 끝난 것으로 답합니다. 그런데
     * 화면 코드는 지도를 만든 **뒤에** 듣기 시작하므로, 기록해두지 않으면
     * 이미 지나간 신호를 영영 못 받고 가림막이 안 걷힙니다.
     */
    tilesDone = false;

    constructor(
      readonly div: HTMLElement,
      readonly options: unknown,
    ) {
      // 같은 자리에서 부르면 아직 아무도 안 듣고 있습니다. 한 틱 뒤에 알립니다.
      setTimeout(() => {
        this.tilesDone = true;
        this.emit('tilesloaded');
      }, 0);
    }
    panTo() {}
    panBy() {}
    getDiv() {
      return this.div;
    }

    // 위치를 고르는 핀과 가림막이 이걸 씁니다. 핸들러를 버리면 그 화면이
    // 통째로 예외로 죽거나(핀) 영영 안 걷힙니다(가림막).
    addListener(event: string, handler: () => void) {
      (this.listeners[event] ??= []).push(handler);
      // 늦게 붙은 쪽에도 지나간 신호를 한 번 줍니다.
      if (event === 'tilesloaded' && this.tilesDone) setTimeout(handler, 0);

      return {
        remove: () => {
          this.listeners[event] = (this.listeners[event] ?? []).filter((one) => one !== handler);
        },
      };
    }

    emit(event: string) {
      for (const handler of this.listeners[event] ?? []) handler();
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
