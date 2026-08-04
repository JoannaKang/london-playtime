import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AdminLogin } from './AdminLogin';
import type { SendResult } from './adminSession';

const accepting = (): Promise<SendResult> => Promise.resolve({ ok: true });

const setup = (onSend: (email: string) => Promise<SendResult> = vi.fn(accepting)) => {
  render(<AdminLogin onSend={onSend} />);
  return onSend;
};

const type = (value: string) => userEvent.type(screen.getByLabelText('이메일'), value);
const submit = () => userEvent.click(screen.getByRole('button', { name: '링크 보내기' }));

describe('AdminLogin', () => {
  it('적은 주소로 링크를 보낸다', async () => {
    const onSend = setup();

    await type('owner@example.com');
    await submit();

    expect(onSend).toHaveBeenCalledWith('owner@example.com');
  });

  it('보냈다고만 알려준다', async () => {
    setup();

    await type('owner@example.com');
    await submit();

    // "그런 계정 없음"과 구분해 주면 이메일을 하나씩 넣어보며 누가
    // 관리자인지 찾아낼 수 있습니다.
    expect(await screen.findByRole('status')).toHaveTextContent(/보냈어요/);
  });

  it('실패하면 이유를 그대로 전한다', async () => {
    setup(vi.fn(async (): Promise<SendResult> => ({ ok: false, message: '조금 뒤에 다시 눌러주세요.' })));

    await type('owner@example.com');
    await submit();

    expect(await screen.findByRole('alert')).toHaveTextContent('조금 뒤에 다시 눌러주세요.');
  });

  it('주소를 안 적으면 누를 수 없다', () => {
    setup();

    // 부르면 메일 발송 한도를 소모합니다. 결과가 뻔한 요청은 보내지 않습니다.
    expect(screen.getByRole('button', { name: '링크 보내기' })).toBeDisabled();
  });

  it('보내는 동안 다시 눌리지 않는다', async () => {
    let release = () => undefined as void;
    const onSend = vi.fn(
      () => new Promise<SendResult>((resolve) => (release = () => resolve({ ok: true }))),
    );
    setup(onSend);

    await type('owner@example.com');
    await submit();

    expect(screen.getByRole('button', { name: '보내는 중…' })).toBeDisabled();
    release();
  });

  it('로그인 전에는 아무것도 알려주지 않는다', () => {
    setup();

    // 이 주소는 누구나 열 수 있습니다. 열어본 사람이 알게 되는 것은
    // "여기는 관리자 자리"뿐이어야 합니다.
    expect(screen.getByRole('heading', { name: '관리자 전용이에요' })).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/대기|건|승인|제출/);
  });

  it('폰에서 이메일 자판이 뜨게 한다', () => {
    setup();

    const input = screen.getByLabelText('이메일');
    expect(input).toHaveAttribute('type', 'email');
    expect(input).toHaveAttribute('inputmode', 'email');
  });
});
