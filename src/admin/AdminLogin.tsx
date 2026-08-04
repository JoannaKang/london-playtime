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
 */

export interface AdminLoginProps {
  onSend: (email: string) => Promise<SendResult>;
  /** 왜 다시 로그인해야 하는지. 링크가 만료됐을 때 등. */
  notice?: string;
}

type Phase =
  | { name: 'idle' }
  | { name: 'sending' }
  | { name: 'sent' }
  | { name: 'failed'; message: string };

export function AdminLogin({ onSend, notice }: AdminLoginProps) {
  const [email, setEmail] = useState('');
  const [phase, setPhase] = useState<Phase>({ name: 'idle' });

  const send = async (event: React.FormEvent) => {
    event.preventDefault();
    if (phase.name === 'sending' || email.trim() === '') return;

    setPhase({ name: 'sending' });
    const result = await onSend(email);
    setPhase(result.ok ? { name: 'sent' } : { name: 'failed', message: result.message });
  };

  return (
    <main className="admin-login">
      <form className="admin-login__form" onSubmit={send}>
        <h1 className="admin-login__title">관리자 전용이에요</h1>
        <p className="admin-login__lede">메일로 보내드린 링크를 누르면 들어옵니다.</p>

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
        />

        <button
          type="submit"
          className="admin-login__submit"
          disabled={phase.name === 'sending' || email.trim() === ''}
        >
          {phase.name === 'sending' ? '보내는 중…' : '링크 보내기'}
        </button>

        {/*
          보냈다고만 말합니다. "그런 계정 없음"과 구분해 주면 이메일을 하나씩
          넣어보며 누가 관리자인지 찾아낼 수 있습니다. 관리자 본인은 메일이
          오는지로 알 수 있으니 이 문구로 충분합니다.
        */}
        {phase.name === 'sent' && (
          <p className="admin-login__note" role="status">
            보냈어요. 메일함에서 링크를 눌러주세요. 안 보이면 스팸함도 봐주세요.
          </p>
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
