import { onGoogleMapsAuthFailure } from './googleMapsAuthFailure';

/** 구글이 인증 실패 시 부르는 전역 콜백을 흉내 냅니다. */
const simulateAuthFailure = () => window.gm_authFailure?.();

describe('onGoogleMapsAuthFailure', () => {
  it('구글이 인증 실패를 알리면 구독자에게 전달한다', () => {
    const listener = vi.fn();
    const unsubscribe = onGoogleMapsAuthFailure(listener);

    simulateAuthFailure();

    expect(listener).toHaveBeenCalledTimes(1);
    unsubscribe();
  });

  it('구독을 해제하면 더 이상 받지 않는다', () => {
    const listener = vi.fn();
    const unsubscribe = onGoogleMapsAuthFailure(listener);

    unsubscribe();
    simulateAuthFailure();

    expect(listener).not.toHaveBeenCalled();
  });

  it('여러 구독자에게 모두 전달한다', () => {
    const first = vi.fn();
    const second = vi.fn();
    const unsubscribeFirst = onGoogleMapsAuthFailure(first);
    const unsubscribeSecond = onGoogleMapsAuthFailure(second);

    simulateAuthFailure();

    expect(first).toHaveBeenCalledTimes(1);
    expect(second).toHaveBeenCalledTimes(1);
    unsubscribeFirst();
    unsubscribeSecond();
  });

  it('전달 도중 구독을 해제해도 나머지가 안전하게 처리된다', () => {
    const second = vi.fn();
    let unsubscribeSecond = () => {};
    const unsubscribeFirst = onGoogleMapsAuthFailure(() => unsubscribeSecond());
    unsubscribeSecond = onGoogleMapsAuthFailure(second);

    expect(() => simulateAuthFailure()).not.toThrow();

    unsubscribeFirst();
  });
});
