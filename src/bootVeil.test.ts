import { renderHook } from '@testing-library/react';
import { useBootVeil, VEIL_ID } from './bootVeil';

const putVeil = () => {
  const veil = document.createElement('div');
  veil.id = VEIL_ID;
  document.body.append(veil);
  return veil;
};

const veilOnScreen = () => document.getElementById(VEIL_ID) !== null;

describe('첫 화면 가림막', () => {
  afterEach(() => document.getElementById(VEIL_ID)?.remove());

  it('준비되기 전에는 덮어둔다', () => {
    putVeil();

    renderHook(() => useBootVeil(false));

    expect(veilOnScreen()).toBe(true);
  });

  it('준비되면 걷는다', () => {
    putVeil();

    renderHook(() => useBootVeil(true));

    expect(veilOnScreen()).toBe(false);
  });

  it('한 번 걷힌 뒤에는 다시 안 덮는다', () => {
    putVeil();
    const { rerender } = renderHook(({ ready }) => useBootVeil(ready), {
      initialProps: { ready: true },
    });

    /*
     * 장소 목록은 관리자가 등록하거나 「다시 시도」를 누를 때마다 다시
     * loading이 됩니다. 되덮는 구조면 그때마다 살아 있는 지도가 회색으로
     * 덮입니다.
     */
    rerender({ ready: false });

    expect(veilOnScreen()).toBe(false);
  });

  it('가림막이 이미 없어도 죽지 않는다', () => {
    // 8초 타이머가 먼저 치운 경우입니다.
    expect(() => renderHook(() => useBootVeil(true))).not.toThrow();
  });
});
