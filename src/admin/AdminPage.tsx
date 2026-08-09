import { useCallback, useEffect, useRef, useState } from 'react';
import { debugEnabled } from '../shared/debugMode';
import { useTaxonomy } from '../taxonomy/useTaxonomy';
import type { PlaceRecord } from '../shared/placeRow';
import type { QueuedEdit } from '../shared/placeEditRow';
import type { QueuedReview } from '../shared/review';
import { RETIRED } from '../shared/reviewNote';
import { createPlaceFinder, type PlaceFinder } from '../submit/findPlaceByName';
import { useRadioKeys } from '../submit/useRadioKeys';
import { AdminLogin } from './AdminLogin';
import { ReviewQueue } from './ReviewQueue';
import { EditReviewQueue, type EditDecision } from './EditReviewQueue';
import { VisitReviewQueue } from './VisitReviewQueue';
import { ReviewedList } from './ReviewedList';
import { editRows, placeRows, reviewRows } from './reviewedRows';
import {
  createAdminApi,
  type AdminApi,
  type DecideInput,
  type EditDecideInput,
  type ReviewDecideInput,
  type ReviseInput,
} from './adminApi';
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
  /**
   * 고치는 중에 이름과 주소로 핀을 다시 찾습니다.
   *
   * 지도와 같은 키를 씁니다. 없으면 그 버튼이 안 뜨고, 나머지 고치기는
   * 그대로 됩니다 -- 키 하나가 빠졌다고 오타를 못 고치게 되면 안 됩니다.
   */
  findPlace?: PlaceFinder;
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
    findPlace: createPlaceFinder(import.meta.env.VITE_GOOGLE_MAPS_API_KEY),
  };
}

/** 돌아올 주소. 해시는 뺍니다 — Supabase가 그 자리에 토큰을 붙여 보냅니다. */
function currentUrl(): string {
  const { origin, pathname, search } = window.location;
  return `${origin}${pathname}${search}`;
}

/**
 * 무엇을 판정하는 중인지.
 *
 * 셋이 묻는 것이 다릅니다. 장소는 "실재하나, 핀이 맞나", 후기는 "광고인가,
 * 사람이 찍혔나", 정정은 "이 값이 지금 맞나"입니다. 한 줄에 섞어 세우면
 * 카드가 바뀔 때마다 판정 기준을 다시 갈아끼워야 합니다.
 *
 * 순서가 곧 우선순위입니다. 장소가 먼저인 것은 지도에 아직 없는 곳이 밀리면
 * 제출한 사람이 가장 오래 기다리기 때문입니다.
 */
const TABS = [
  { key: 'places', label: '장소' },
  { key: 'reviews', label: '후기' },
  { key: 'edits', label: '정정' },
] as const;

type Tab = (typeof TABS)[number]['key'];

/**
 * 대기 줄을 보는 중인지, 처리한 것을 훑는 중인지.
 *
 * 탭과 곱해집니다 -- 세 종류 각각에 두 줄이 있습니다. 이걸 탭 여섯 개로
 * 펼치지 않는 것은 처리한 것을 보러 오는 일이 드물기 때문입니다. 늘 쓰는
 * 세 개와 가끔 쓰는 세 개를 같은 크기로 늘어놓으면 자주 쓰는 것이 좁아집니다.
 */
type Kind = 'pending' | 'reviewed';

/**
 * 받아온 줄. 어느 탭의 것인지 함께 답니다.
 *
 * 탭 이름을 payload에 넣어두면 장소 자료로 후기 줄을 그리는 일이 아예
 * 불가능해집니다. 지금은 탭을 바꿀 때 loading을 거쳐서 그럴 일이 없지만,
 * 그건 순서에 기댄 안전이라 순서가 바뀌면 조용히 깨집니다.
 */
type Loaded =
  | { tab: 'places'; places: PlaceRecord[]; debug?: unknown }
  | { tab: 'reviews'; reviews: QueuedReview[] }
  | { tab: 'edits'; edits: QueuedEdit[] };

type Phase =
  | { name: 'checking' }
  | { name: 'login' }
  | { name: 'loading' }
  | { name: 'ready'; data: Loaded }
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
  const [tab, setTab] = useState<Tab>('places');
  const [kind, setKind] = useState<Kind>('pending');
  /** 되돌리는 중인 줄. 목록 전체의 버튼을 잠그는 열쇠이기도 합니다. */
  const [undoing, setUndoing] = useState<string>();
  const [undoError, setUndoError] = useState<string>();
  const tabKeys = useRadioKeys((index) => setTab(TABS[index].key), 'tab');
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

  /** 만료됐으면 로그인으로 되돌립니다. 다른 실패는 다시 시도할 수 있게 둡니다. */
  const fell = useCallback((result: { message: string; expired?: boolean }) => {
    if (result.expired) {
      signOut();
      setSession(null);
      return setPhase({ name: 'login' });
    }
    setPhase({ name: 'failed', message: result.message });
  }, []);

  const load = useCallback(
    async (current: AdminSession, which: Tab, of: Kind) => {
      setPhase({ name: 'loading' });
      // 다른 줄을 보러 가면 아까의 되돌리기 실패는 더 이상 이 화면의 말이
      // 아닙니다. 남겨두면 엉뚱한 목록 위에 붙어 있습니다.
      setUndoError(undefined);
      const api = depsRef.current.makeApi(current, setSession);

      if (which === 'edits') {
        const result = await api.fetchEdits(of);
        if (result.ok) {
          return setPhase({ name: 'ready', data: { tab: 'edits', edits: result.value } });
        }
        return fell(result);
      }

      if (which === 'reviews') {
        const result = await api.fetchReviews(of);
        if (result.ok) {
          return setPhase({ name: 'ready', data: { tab: 'reviews', reviews: result.value } });
        }
        return fell(result);
      }

      const result = await api.fetchQueue(of);
      if (result.ok) {
        return setPhase({
          name: 'ready',
          data: { tab: 'places', places: result.value, debug: result.debug },
        });
      }
      return fell(result);
    },
    // deps를 참조로 읽으므로 이 함수는 한 번만 만들어집니다. 여기에 deps를
    // 넣으면 부르는 쪽이 객체를 새로 만들 때마다 화면이 무한히 다시 그려집니다.
    [fell],
  );

  useEffect(() => {
    if (session) void load(session, tab, kind);
  }, [session, tab, kind, load]);

  const refresh = () => session && void load(session, tab, kind);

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

  /*
   * 고치기.
   *
   * decide와 모양이 같습니다 -- 만료면 로그인으로 되돌리고, 아니면 서버
   * 문구를 그대로 올립니다. 둘을 한 함수로 합치지 않는 이유는 보내는
   * 값의 모양이 다르기 때문이고, 그 모양이 다른 것이 요점입니다.
   */
  const revise = async (input: ReviseInput) => {
    if (!session) return { ok: false, message: '다시 로그인해 주세요.' };

    const result = await depsRef.current.makeApi(session, setSession).revise(input);
    if (result.ok) return { ok: true };

    if (result.expired) {
      signOut();
      setSession(null);
      setPhase({ name: 'login' });
    }
    return { ok: false, message: result.message };
  };

  const decideReview = async (input: ReviewDecideInput) => {
    if (!session) return { ok: false, message: '다시 로그인해 주세요.' };

    const result = await depsRef.current.makeApi(session, setSession).decideReview(input);
    if (result.ok) return { ok: true };

    if (result.expired) {
      signOut();
      setSession(null);
      setPhase({ name: 'login' });
    }
    return { ok: false, message: result.message };
  };

  /*
   * 정정 판정.
   *
   * 승인이 지도의 장소를 실제로 고칩니다. 성공하면 줄을 다시 받아옵니다 --
   * 반영된 값이 다음 카드의 "지금 값"으로 들어가야, 같은 속성을 고치려는
   * 다음 제안이 그새 바뀐 줄로 제대로 걸립니다.
   */
  const decideEdit = async (input: EditDecision) => {
    if (!session) return { ok: false, message: '다시 로그인해 주세요.' };

    const asked: EditDecideInput =
      input.decision === 'approve'
        ? {
            id: input.id,
            placeId: input.placeId,
            from: 'pending',
            decision: 'approve',
            applyKeys: input.applyKeys,
            applyCategory: input.applyCategory,
            applyLocation: input.applyLocation,
          }
        : {
            id: input.id,
            placeId: input.placeId,
            from: 'pending',
            decision: 'reject',
            reason: input.reason,
          };

    const result = await depsRef.current.makeApi(session, setSession).decideEdit(asked);
    if (result.ok) {
      refresh();
      return { ok: true };
    }

    if (result.expired) {
      signOut();
      setSession(null);
      setPhase({ name: 'login' });
    }
    return { ok: false, message: result.message };
  };

  /*
   * 처리한 것을 대기 줄로 되돌립니다.
   *
   * 반대 판정이 아니라 판정하기 전으로 되돌리는 것입니다. 여기서 곧바로
   * 승인하게 두면 훑어보다가 한 번의 실수로 지도에 올라갑니다.
   *
   * 문 닫았다고 내린 장소를 다시 올리는 길이기도 합니다. 그것 말고는
   * 데이터베이스를 직접 고치는 수밖에 없었습니다.
   */
  const undo = async (
    id: string,
    from: PlaceRecord['status'],
    send: (input: { id: string; from: PlaceRecord['status']; decision: 'undo' }) => Promise<{
      ok: boolean;
      message?: string;
    }>,
  ) => {
    // 두 건이 엇갈리면 어느 것이 처리됐는지 화면과 실제가 어긋납니다.
    if (undoing) return;
    setUndoing(id);
    setUndoError(undefined);

    const result = await send({ id, from, decision: 'undo' });
    setUndoing(undefined);

    // 성공했으면 줄을 다시 받아옵니다. 되돌린 건이 목록에 남아 있으면
    // 한 번 더 누를 수 있고, 그 두 번째는 409로 떨어집니다.
    if (result.ok) return refresh();
    setUndoError(result.message ?? '되돌리지 못했어요.');
  };

  /**
   * 올라간 장소를 지도에서 내립니다.
   *
   * 되돌리기와 달리 여기서 끝납니다. 문 닫았거나 잘못 올린 곳을 대기 줄에
   * 다시 세워봐야 또 판정해야 할 뿐입니다.
   *
   * 사유는 retired로 고정입니다. 고르게 하지 않는 이유는 나머지 셋이 전부
   * "왜 안 올렸나"이기 때문입니다 -- 광고라서, 이미 있어서, 정보가 없어서.
   * 이미 올린 것을 내리는 이유는 그 셋과 결이 다릅니다.
   *
   * 되돌리기와 같은 자물쇠를 씁니다. 두 건이 엇갈리면 어느 것이 처리됐는지
   * 화면과 실제가 어긋납니다.
   */
  const retire = async (id: string) => {
    if (undoing) return;
    setUndoing(id);
    setUndoError(undefined);

    // decide를 그대로 씁니다. 토큰이 만료됐을 때 로그인 화면으로 보내는
    // 일까지 거기 있어서, 따로 부르면 그 처리가 이 길에서만 빠집니다.
    const result = await decide({ id, from: 'approved', decision: 'reject', reason: RETIRED });
    setUndoing(undefined);

    if (result.ok) return refresh();
    setUndoError(result.message ?? '내리지 못했어요.');
  };

  /** 훑어볼 줄. 무엇을 처리했든 목록 모양은 하나입니다. */
  const reviewedRows = (data: Loaded) => {
    if (data.tab === 'places') {
      return placeRows(
        data.places,
        (place) => void undo(place.id, place.status, decide),
        (place) => void retire(place.id),
      );
    }
    if (data.tab === 'reviews') {
      return reviewRows(data.reviews, (review) =>
        void undo(review.id, review.status, decideReview),
      );
    }
    return editRows(data.edits);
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

  const ready = phase.name === 'ready' ? phase.data : null;

  return (
    <main className="admin-page">
      <div className="admin-page__top">
        <div
          className="admin-tabs"
          role="tablist"
          aria-label="판정할 것"
          ref={tabKeys.ref}
          onKeyDown={tabKeys.onKeyDown}
        >
          {TABS.map(({ key, label }) => (
            <button
              key={key}
              type="button"
              role="tab"
              className="admin-tabs__tab"
              aria-selected={tab === key}
              // 고르지 않은 탭은 Tab 키 순회에서 뺍니다. 묶음 전체가 한 번에
              // 들어오고 나가는 것이 탭의 규칙입니다.
              tabIndex={tab === key ? 0 : -1}
              onClick={() => setTab(key)}
            >
              {label}
            </button>
          ))}
        </div>

        {/*
          처리한 것으로 가는 길.

          탭 안에 넣지 않습니다. 탭은 무엇을 판정하는지를 고르는 자리이고,
          이것은 그 안에서 어느 줄을 볼지입니다. 돌아오는 길은 목록 자신이
          갖고 있어서 여기서는 갈 때만 보입니다.
        */}
        {kind === 'pending' && (
          <button
            type="button"
            className="admin-page__reviewed"
            onClick={() => setKind('reviewed')}
          >
            처리한 것
          </button>
        )}

        {/*
          로그아웃은 하루에 한 번 볼까 말까 한 것이라 엄지가 안 닿아도 됩니다.
          판정 버튼 근처에 두면 그게 더 나쁩니다.
        */}
        <button type="button" className="admin-page__leave" onClick={leave}>
          로그아웃
        </button>
      </div>

      {phase.name === 'loading' && <p className="admin-page__message">불러오는 중…</p>}

      {phase.name === 'failed' && (
        <div className="admin-page__message" role="alert">
          <p>{phase.message}</p>
          <button type="button" className="admin-page__retry" onClick={refresh}>
            다시 시도
          </button>
        </div>
      )}

      {ready && kind === 'reviewed' && (
        <ReviewedList
          rows={reviewedRows(ready)}
          undoing={undoing}
          error={undoError}
          onBack={() => setKind('pending')}
        />
      )}

      {ready?.tab === 'places' && ready.debug !== undefined && debugEnabled() && (
        <pre className="admin-page__debug">{JSON.stringify(ready.debug, null, 1)}</pre>
      )}
      {kind === 'pending' && ready?.tab === 'places' && (
        <ReviewQueue
          places={ready.places}
          categories={categories}
          attributes={attributes}
          onDecide={decide}
          onRevise={revise}
          findPlace={deps.findPlace}
          onRefresh={refresh}
        />
      )}

      {kind === 'pending' && ready?.tab === 'reviews' && (
        <VisitReviewQueue reviews={ready.reviews} onDecide={decideReview} onRefresh={refresh} />
      )}

      {kind === 'pending' && ready?.tab === 'edits' && (
        <EditReviewQueue
          edits={ready.edits}
          categories={categories}
          attributes={attributes}
          onDecide={decideEdit}
        />
      )}
    </main>
  );
}
