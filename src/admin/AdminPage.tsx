import { useCallback, useEffect, useRef, useState } from 'react';
import { debugEnabled } from '../shared/debugMode';
import { useTaxonomy } from '../taxonomy/useTaxonomy';
import type { PlaceRecord } from '../shared/placeRow';
import { AdminLogin } from './AdminLogin';
import { ReviewQueue } from './ReviewQueue';
import { createAdminApi, type AdminApi, type DecideInput } from './adminApi';
import {
  keepSession,
  readAuthConfig,
  readAuthError,
  readSessionFromUrl,
  resumeSession,
  sendMagicLink,
  signOut,
  verifyCode,
  type AdminSession,
  type AuthConfig,
  type SendResult,
} from './adminSession';
import './AdminPage.css';

/**
 * 관리자 화면 전체.
 *
 * 세션이 있으면 줄을, 없으면 로그인을 그립니다. 그 사이의 일들 — 메일 링크로
 * 돌아온 것을 알아채고, 저장해둔 토큰으로 다시 들어가고, 만료되면 로그인으로
 * 되돌리는 것 — 이 여기 있습니다.
 *
 * 이 화면은 가리개일 뿐 보안이 아닙니다. 실제 방어선은 서버가 토큰을 확인하고
 * ADMIN_EMAIL과 대조하는 것입니다. 여기를 건너뛰어도 얻는 것이 없습니다.
 */

export interface AdminPageDeps {
  config: AuthConfig | null;
  resume: () => Promise<AdminSession | null>;
  fromUrl: () => AdminSession | null;
  /** 로그인 링크가 실패했으면 그 이유. 없으면 null입니다. */
  authError: () => string | null;
  send: (email: string) => Promise<SendResult>;
  /** 메일로 온 숫자로 들어갑니다. */
  verify: (email: string, code: string) => Promise<AdminSession | null>;
  makeApi: (session: AdminSession, onSession: (next: AdminSession) => void) => AdminApi;
}

/** 실제로 쓰는 것들. 테스트는 이 자리에 가짜를 끼웁니다. */
export function defaultDeps(): AdminPageDeps {
  const config = readAuthConfig(import.meta.env);

  return {
    config,
    resume: () => (config ? resumeSession(config) : Promise.resolve(null)),
    fromUrl: () => readSessionFromUrl(window.location, window.history),
    authError: () => readAuthError(window.location, window.history),
    send: (email) =>
      config
        ? // 지금 있는 자리로 돌아옵니다. /admin으로 못 박으면 /?admin으로
          // 들어온 사람이 링크를 눌렀을 때 없는 주소로 갑니다.
          sendMagicLink(config, email, currentUrl())
        : Promise.resolve({ ok: false, message: '설정이 빠져 있어요.' }),
    verify: (email, code) =>
      config ? verifyCode(config, email, code) : Promise.resolve(null),
    makeApi: (session, onSession) =>
      createAdminApi({ config: config as AuthConfig, session, onSession }),
  };
}

/** 돌아올 주소. 해시는 뺍니다 — Supabase가 그 자리에 토큰을 붙여 보냅니다. */
function currentUrl(): string {
  const { origin, pathname, search } = window.location;
  return `${origin}${pathname}${search}`;
}

type Phase =
  | { name: 'checking' }
  | { name: 'login' }
  | { name: 'loading' }
  | { name: 'ready'; places: PlaceRecord[]; debug?: unknown }
  | { name: 'failed'; message: string };

/**
 * 한 번만 만듭니다.
 *
 * 기본값 자리에서 defaultDeps()를 부르면 렌더마다 새 객체가 생깁니다. 그러면
 * 아래 load가 매번 새로 만들어지고, 그걸 보는 효과가 다시 돌고, 상태가 바뀌어
 * 또 렌더되고... 화면이 "불러오는 중"에서 영영 멈춥니다.
 *
 * 실제로 그렇게 배포됐습니다. 테스트는 늘 deps를 직접 넘겨줘서 이 경로가 한
 * 번도 돌지 않았습니다.
 */
const DEFAULT_DEPS = defaultDeps();

export function AdminPage({ deps = DEFAULT_DEPS }: { deps?: AdminPageDeps }) {
  const [session, setSession] = useState<AdminSession | null>(null);
  const [phase, setPhase] = useState<Phase>({ name: 'checking' });
  // 주소에서 한 번만 읽습니다. 읽는 순간 주소에서 지워지기 때문입니다.
  const [notice] = useState(() => deps.authError());
  const { categories, attributes } = useTaxonomy();

  /*
   * deps를 붙잡아 둡니다.
   *
   * 위의 기본값만으로도 지금은 충분하지만, 부르는 쪽이 인라인 객체를 넘기면
   * 같은 무한 반복이 그대로 돌아옵니다. 이 컴포넌트가 스스로 막습니다.
   */
  const depsRef = useRef(deps);
  depsRef.current = deps;

  /*
   * 들어오는 길이 둘입니다.
   *
   * 메일의 링크를 눌러 방금 돌아온 경우와, 예전에 로그인해두고 다시 연 경우.
   * 앞의 것을 먼저 봅니다 — 링크로 왔다면 그게 가장 최신입니다.
   */
  useEffect(() => {
    let alive = true;

    const arrived = depsRef.current.fromUrl();
    if (arrived) {
      keepSession(arrived);
      setSession(arrived);
      return;
    }

    void depsRef.current.resume().then((resumed) => {
      if (!alive) return;
      setSession(resumed);
      if (!resumed) setPhase({ name: 'login' });
    });

    return () => {
      alive = false;
    };
    // 처음 한 번만 봅니다. 이후의 세션 변화는 아래 흐름이 다룹니다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const load = useCallback(
    async (current: AdminSession) => {
      setPhase({ name: 'loading' });
      const api = depsRef.current.makeApi(current, setSession);
      const result = await api.fetchQueue('pending');

      if (result.ok) return setPhase({ name: 'ready', places: result.value, debug: result.debug });

      // 만료됐으면 로그인으로 되돌립니다. 다른 실패는 다시 시도할 수 있게 둡니다.
      if (result.expired) {
        signOut();
        setSession(null);
        return setPhase({ name: 'login' });
      }
      setPhase({ name: 'failed', message: result.message });
    },
    // deps를 참조로 읽으므로 이 함수는 한 번만 만들어집니다. 여기에 deps를
    // 넣으면 부르는 쪽이 객체를 새로 만들 때마다 화면이 무한히 다시 그려집니다.
    [],
  );

  useEffect(() => {
    if (session) void load(session);
  }, [session, load]);

  const decide = async (input: DecideInput) => {
    if (!session) return { ok: false, message: '다시 로그인해 주세요.' };

    const result = await depsRef.current.makeApi(session, setSession).decide(input);
    if (result.ok) return { ok: true };

    if (result.expired) {
      signOut();
      setSession(null);
      setPhase({ name: 'login' });
    }
    return { ok: false, message: result.message };
  };

  const leave = () => {
    signOut();
    setSession(null);
    setPhase({ name: 'login' });
  };

  if (!deps.config) {
    return (
      <main className="admin-page admin-page--message">
        <p>설정이 빠져 있어요. 환경변수를 확인해주세요.</p>
      </main>
    );
  }

  if (phase.name === 'checking') {
    return (
      <main className="admin-page admin-page--message">
        {/* 로그인 화면을 먼저 번쩍 보여주면, 이미 로그인한 사람이 로그아웃된 줄 압니다. */}
        <p>확인하는 중…</p>
      </main>
    );
  }

  if (phase.name === 'login')
    return (
      <AdminLogin
        onSend={deps.send}
        onVerify={async (email, code) => {
          const entered = await depsRef.current.verify(email, code);
          if (entered) setSession(entered);
          return entered !== null;
        }}
        notice={notice ?? undefined}
      />
    );

  return (
    <main className="admin-page">
      {phase.name === 'loading' && (
        <p className="admin-page__message">불러오는 중…</p>
      )}

      {phase.name === 'failed' && (
        <div className="admin-page__message" role="alert">
          <p>{phase.message}</p>
          <button
            type="button"
            className="admin-page__retry"
            onClick={() => session && void load(session)}
          >
            다시 시도
          </button>
        </div>
      )}

      {phase.name === 'ready' && phase.debug !== undefined && debugEnabled() && (
        <pre className="admin-page__debug">{JSON.stringify(phase.debug, null, 1)}</pre>
      )}

      {phase.name === 'ready' && (
        <ReviewQueue
          places={phase.places}
          categories={categories}
          attributes={attributes}
          onDecide={decide}
          onRefresh={() => session && void load(session)}
        />
      )}

      {/*
        로그아웃은 하루에 한 번 볼까 말까 한 것이라 엄지가 안 닿아도 됩니다.
        판정 버튼 근처에 두면 그게 더 나쁩니다.
      */}
      <button type="button" className="admin-page__leave" onClick={leave}>
        로그아웃
      </button>
    </main>
  );
}
