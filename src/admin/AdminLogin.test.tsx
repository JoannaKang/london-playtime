import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AdminLogin } from './AdminLogin';
import type { SendResult } from './adminSession';

const accepting = (): Promise<SendResult> => Promise.resolve({ ok: true });

const setup = (
  onSend: (email: string) => Promise<SendResult> = vi.fn(accepting),
  onVerify: (email: string, code: string) => Promise<boolean> = vi.fn(async () => true),
) => {
  render(<AdminLogin onSend={onSend} onVerify={onVerify} />);
  return { onSend, onVerify };
};

const type = (value: string) => userEvent.type(screen.getByLabelText('이메일'), value);
const submit = () => userEvent.click(screen.getByRole('button', { name: '메일 받기' }));
const enter = (code: string) => userEvent.type(screen.getByLabelText('메일의 숫자'), code);
const go = () => userEvent.click(screen.getByRole('button', { name: '들어가기' }));

describe('AdminLogin', () => {
  it('적은 주소로 링크를 보낸다', async () => {
    const { onSend } = setup();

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
    expect(screen.getByRole('button', { name: '메일 받기' })).toBeDisabled();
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

  it('보내기 전에는 숫자 칸을 보여주지 않는다', () => {
    setup();

    // 아직 적을 숫자가 없습니다. 미리 보여주면 뭘 넣으라는 건지 모릅니다.
    expect(screen.queryByLabelText('메일의 숫자')).not.toBeInTheDocument();
  });

  it('보내지 못했으면 숫자 칸을 열지 않는다', async () => {
    setup(vi.fn(async (): Promise<SendResult> => ({ ok: false, message: '조금 뒤에 다시 눌러주세요.' })));

    await type('owner@example.com');
    await submit();

    // 메일이 안 나갔으니 받은 숫자도 없습니다.
    expect(screen.queryByLabelText('메일의 숫자')).not.toBeInTheDocument();
  });

  it('숫자를 적으면 그 주소와 함께 확인한다', async () => {
    const { onVerify } = setup();

    await type('owner@example.com');
    await submit();
    await enter('123456');
    await go();

    expect(onVerify).toHaveBeenCalledWith('owner@example.com', '123456');
  });

  it('숫자가 틀리면 칸을 열어둔 채로 알려준다', async () => {
    setup(vi.fn(accepting), vi.fn(async () => false));

    await type('owner@example.com');
    await submit();
    await enter('111111');
    await go();

    expect(await screen.findByRole('alert')).toHaveTextContent('숫자가 맞지 않아요.');
    // 다시 닫아버리면 메일을 또 받게 됩니다. 한 자 고쳐 넣으면 되는 일입니다.
    expect(screen.getByLabelText('메일의 숫자')).toBeInTheDocument();
  });

  it('숫자를 안 적으면 누를 수 없다', async () => {
    setup();

    await type('owner@example.com');
    await submit();

    expect(await screen.findByRole('button', { name: '들어가기' })).toBeDisabled();
  });

  it('확인하는 동안 다시 눌리지 않는다', async () => {
    let release = () => undefined as void;
    const onVerify = vi.fn(
      () => new Promise<boolean>((resolve) => (release = () => resolve(true))),
    );
    setup(vi.fn(accepting), onVerify);

    await type('owner@example.com');
    await submit();
    await enter('123456');
    await go();

    expect(screen.getByRole('button', { name: '확인하는 중…' })).toBeDisabled();
    expect(screen.getByLabelText('메일의 숫자')).toBeDisabled();
    release();
  });

  it('폰이 메일에서 숫자를 읽어 올릴 수 있게 한다', async () => {
    setup();

    await type('owner@example.com');
    await submit();

    // one-time-code가 붙어 있어야 iOS가 자판 위에 숫자를 띄워줍니다.
    const input = await screen.findByLabelText('메일의 숫자');
    expect(input).toHaveAttribute('autocomplete', 'one-time-code');
    expect(input).toHaveAttribute('inputmode', 'numeric');
  });

  it('보낸 뒤에는 다시 보내기로 바뀐다', async () => {
    setup();

    await type('owner@example.com');
    await submit();

    // 같은 자리에 "메일 받기"가 그대로 있으면 안 보낸 줄 알고 또 누릅니다.
    expect(await screen.findByRole('button', { name: '다시 보내기' })).toBeInTheDocument();
  });
});
