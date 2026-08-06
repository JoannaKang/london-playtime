import { readFileSync } from 'node:fs';
import { act, renderHook } from '@testing-library/react';
import { SHEET_EXIT_MS, useSheetExit } from './useSheetExit';

describe('useSheetExit', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('값이 있으면 그대로 그린다', () => {
    const { result } = renderHook(() => useSheetExit('a'));

    expect(result.current.shown).toBe('a');
    expect(result.current.closing).toBe(false);
  });

  it('값이 사라져도 잠깐 남아 있는다', () => {
    const { result, rerender } = renderHook(({ v }) => useSheetExit(v), {
      initialProps: { v: 'a' as string | null },
    });

    rerender({ v: null });

    // 아직 화면에 있습니다. 없으면 미끄러질 것이 없습니다.
    expect(result.current.shown).toBe('a');
    expect(result.current.closing).toBe(true);
  });

  it('시간이 지나면 사라진다', () => {
    const { result, rerender } = renderHook(({ v }) => useSheetExit(v), {
      initialProps: { v: 'a' as string | null },
    });

    rerender({ v: null });
    act(() => void vi.advanceTimersByTime(SHEET_EXIT_MS));

    expect(result.current.shown).toBeNull();
    expect(result.current.closing).toBe(false);
  });

  it('나가던 중에 새 값이 오면 다시 들어온다', () => {
    const { result, rerender } = renderHook(({ v }) => useSheetExit(v), {
      initialProps: { v: 'a' as string | null },
    });

    rerender({ v: null });
    // 다 나가기 전에 다른 핀을 누른 경우입니다.
    act(() => void vi.advanceTimersByTime(SHEET_EXIT_MS / 2));
    rerender({ v: 'b' });

    expect(result.current.shown).toBe('b');
    expect(result.current.closing).toBe(false);
  });

  it('나가던 중에 새 값이 왔으면 옛 타이머가 그걸 지우지 않는다', () => {
    const { result, rerender } = renderHook(({ v }) => useSheetExit(v), {
      initialProps: { v: 'a' as string | null },
    });

    rerender({ v: null });
    act(() => void vi.advanceTimersByTime(SHEET_EXIT_MS / 2));
    rerender({ v: 'b' });
    // 걷어내지 않으면 이 시점에 옛 타이머가 터져 새 시트를 닫습니다.
    act(() => void vi.advanceTimersByTime(SHEET_EXIT_MS));

    expect(result.current.shown).toBe('b');
  });

  it('처음부터 없었으면 나가는 중이 아니다', () => {
    const { result } = renderHook(() => useSheetExit<string>(null));

    // 첫 화면에서 시트가 나가는 애니메이션을 그리면 안 됩니다.
    expect(result.current.shown).toBeNull();
    expect(result.current.closing).toBe(false);
  });

  it('장소가 곧바로 바뀌면 나가지 않는다', () => {
    const { result, rerender } = renderHook(({ v }) => useSheetExit(v), {
      initialProps: { v: 'a' as string | null },
    });

    // 시트가 열린 채로 다른 핀을 누르는 흔한 길입니다.
    rerender({ v: 'b' });

    expect(result.current.shown).toBe('b');
    expect(result.current.closing).toBe(false);
  });
});

describe('나가는 시간', () => {
  it('--dur-panel과 같은 값이다', () => {
    const css = readFileSync('src/index.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    const token = /--dur-panel:\s*(\d+)ms\s*;/.exec(css)?.[1];

    /*
     * 실패하면 한쪽만 바뀐 것입니다. CSS는 TS 상수를 못 읽으므로 둘을 맞추는
     * 것은 사람의 일이고, 사람은 한쪽만 고칩니다. 짧으면 미처 나가기 전에
     * 요소가 사라지고, 길면 다 나간 자리가 빈 채로 남습니다.
     */
    expect(Number(token)).toBe(SHEET_EXIT_MS);
  });
});
