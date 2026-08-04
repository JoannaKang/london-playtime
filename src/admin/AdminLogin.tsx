import { useState } from 'react';
import type { SendResult } from './adminSession';
import './AdminLogin.css';

/**
 * 관리자 로그인 화면.
 *
 * 이 화면은 가리개일 뿐 보안이 아닙니다. 실제 방어선은 서버가 토큰을 확인하고
 * ADMIN_EMAIL과 대조하는 것입니다. 여기를 뚫어도 얻는 것이 없습니다.
 *
 * 그래서 더더욱, 로그인 전에는 아무것도 보여주지 않습니다. 대기 건수도,
 * 제출이 있다는 사실도, 관리자가 누구인지도. 이 주소는 누구나 열 수 있고
 * 열어본 사람이 알게 되는 것은 "여기는 관리자 자리"뿐이어야 합니다.
 *
 * 들어오는 길이 둘입니다. 메일의 링크를 누르거나, 함께 온 숫자를 옮겨 적거나.
 * 링크는 한 번 열면 소모되는데 메일 앱이나 보안 필터가 미리 열어보는 일이
 * 있어서, 사용자가 누를 때는 이미 죽어 있곤 합니다. 숫자는 그런 일이
 * 없습니다. 둘 다 두고 되는 쪽을 쓰게 합니다.
 */

export interface AdminLoginProps {
  onSend: (email: string) => Promise<SendResult>;
  /** 숫자로 들어갑니다. 성공하면 부모가 화면을 넘깁니다. */
  onVerify: (email: string, code: string) => Promise<boolean>;
  /** 왜 다시 로그인해야 하는지. 링크가 만료됐을 때 등. */
  notice?: string;
}

type Phase =
  | { name: 'idle' }
  | { name: 'sending' }
  | { name: 'sent' }
  | { name: 'verifying' }
  | { name: 'failed'; message: string };

export function AdminLogin({ onSend, onVerify, notice }: AdminLoginProps) {
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [phase, setPhase] = useState<Phase>({ name: 'idle' });
  /*
   * 메일이 실제로 나간 적이 있는지. 한 번 열린 숫자 칸은 다시 닫지 않습니다 —
   * 잘못 적었다고 처음부터 하게 하면 메일 발송 한도만 더 씁니다.
   * 보내기가 실패했을 때는 열지 않습니다. 적을 숫자가 아직 없습니다.
   */
  const [asked, setAsked] = useState(false);

  const busy = phase.name === 'sending' || phase.name === 'verifying';

  const send = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy || email.trim() === '') return;

    setPhase({ name: 'sending' });
    const result = await onSend(email);
    if (result.ok) setAsked(true);
    setPhase(result.ok ? { name: 'sent' } : { name: 'failed', message: result.message });
  };

  const verify = async () => {
    if (busy || code.trim() === '') return;

    setPhase({ name: 'verifying' });
    const entered = await onVerify(email, code);
    // 성공하면 부모가 이 화면을 걷어냅니다. 여기서는 실패만 다룹니다.
    if (!entered) {
      setPhase({ name: 'failed', message: '숫자가 맞지 않아요. 메일을 다시 확인해주세요.' });
    }
  };

  return (
    <main className="admin-login">
      <form className="admin-login__form" onSubmit={send}>
        <h1 className="admin-login__title">관리자 전용이에요</h1>
        <p className="admin-login__lede">메일의 링크를 누르거나, 함께 온 숫자를 적어주세요.</p>

        {/*
          왜 여기 다시 왔는지 먼저 말해줍니다. 이게 없으면 만료된 링크를
          계속 누르며 시간을 씁니다.
        */}
        {notice && (
          <p className="admin-login__error" role="alert">
            {notice}
          </p>
        )}

        <label className="admin-login__label" htmlFor="admin-email">
          이메일
        </label>
        <input
          id="admin-email"
          className="admin-login__input"
          type="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          // 폰에서 자판이 바로 이메일용으로 뜨고, 저장된 주소가 제안됩니다.
          inputMode="email"
          autoComplete="email"
          autoCapitalize="none"
          spellCheck={false}
          placeholder="you@example.com"
          disabled={busy}
        />

        <button
          type="submit"
          className="admin-login__submit"
          disabled={busy || email.trim() === ''}
        >
          {phase.name === 'sending' ? '보내는 중…' : asked ? '다시 보내기' : '메일 받기'}
        </button>

        {/*
          보냈다고만 말합니다. "그런 계정 없음"과 구분해 주면 이메일을 하나씩
          넣어보며 누가 관리자인지 찾아낼 수 있습니다.
        */}
        {asked && (
          <>
            <p className="admin-login__note" role="status">
              보냈어요. 안 보이면 스팸함도 봐주세요.
            </p>

            <label className="admin-login__label" htmlFor="admin-code">
              메일의 숫자
            </label>
            <input
              id="admin-code"
              className="admin-login__input admin-login__input--code"
              type="text"
              value={code}
              onChange={(event) => setCode(event.target.value)}
              /*
                one-time-code를 붙이면 iOS가 메일에서 숫자를 읽어 자판 위에
                띄워줍니다. 폰에서 앱을 오가지 않고 한 번에 끝납니다.
              */
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={8}
              placeholder="123456"
              disabled={busy}
            />

            <button
              type="button"
              className="admin-login__submit"
              onClick={verify}
              disabled={busy || code.trim() === ''}
            >
              {phase.name === 'verifying' ? '확인하는 중…' : '들어가기'}
            </button>
          </>
        )}

        {phase.name === 'failed' && (
          <p className="admin-login__error" role="alert">
            {phase.message}
          </p>
        )}
      </form>
    </main>
  );
}
