import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CURRENT_PLACE_SCHEMA_VERSION } from '../shared/place';
import type { PlaceRecord } from '../shared/placeRow';
import type { QueuedEdit } from '../shared/placeEditRow';
import type { QueuedReview } from '../shared/review';
import { AdminPage, type AdminPageDeps } from './AdminPage';
import type { AdminSession } from './adminSession';

const session: AdminSession = {
  accessToken: '접근',
  refreshToken: '갱신',
  email: 'owner@example.com',
};

const pending: PlaceRecord = {
  id: 'a',
  schemaVersion: CURRENT_PLACE_SCHEMA_VERSION,
  name: 'Scenery',
  address: '171 Union St, London SE1 0LN, UK',
  location: { lat: 51.50366, lng: -0.0993 },
  categorySlug: 'cafe',
  summary: '스페셜티커피 종류가 다양하고 테이블 간격이 넓어서 유모차 진입이 쉬워요.',
  attributes: {},
  tags: [],
  photos: [],
  status: 'pending',
  createdAt: '2026-08-04T07:00:00.000Z',
  updatedAt: '2026-08-04T07:00:00.000Z',
};

const deps = (overrides: Partial<AdminPageDeps> = {}): AdminPageDeps => ({
  config: { url: 'https://project.supabase.co', publishableKey: 'sb_publishable_값' },
  resume: async () => null,
  fromUrl: () => null,
  authError: () => null,
  send: async () => ({ ok: true }),
  verify: async () => null,
  makeApi: () => ({
    fetchQueue: async () => ({ ok: true, value: [pending] }),
    decide: async () => ({ ok: true, value: undefined }),
    ...quietReviews,
  }),
  ...overrides,
});

const setup = (overrides: Partial<AdminPageDeps> = {}) => {
  const resolved = deps(overrides);
  render(<AdminPage deps={resolved} />);
  return resolved;
};

beforeEach(() => {
  window.localStorage.clear();
});

/*
 * 후기 쪽 대역.
 *
 * 이 파일이 보는 것은 장소 줄입니다. 후기까지 진짜로 물어오게 두면 무엇이
 * 깨졌을 때 어느 쪽 때문인지 갈리지 않습니다.
 */
const quietReviews = {
  fetchReviews: async () => ({ ok: true as const, value: [] }),
  decideReview: async () => ({ ok: true as const, value: undefined }),
  fetchEdits: async () => ({ ok: true as const, value: [] }),
  decideEdit: async () => ({ ok: true as const, value: undefined }),
  revise: async () => ({ ok: true as const, value: undefined }),
};

const correction: QueuedEdit = {
  id: 'e1',
  placeId: 'a',
  place: { name: 'Scenery', categorySlug: 'cafe', attributes: { highChair: false } },
  changes: { highChair: { from: false, to: true } },
  closed: false,
  confirmed: false,
  status: 'pending',
  createdAt: '2026-08-06T09:00:00.000Z',
};

const visit: QueuedReview = {
  id: 'r1',
  placeId: 'a',
  placeName: 'Scenery',
  body: '2층에 기저귀 갈이대가 생겼어요. 유아용 의자도 두 개 있습니다.',
  photos: [],
  photoUrls: [],
  status: 'pending',
  createdAt: '2026-08-04T09:00:00.000Z',
};

/** 문 닫았다고 내린 장소. 되살릴 수 있어야 하는 바로 그 줄입니다. */
const retired: PlaceRecord = {
  ...pending,
  status: 'rejected',
  reviewNote: 'retired',
  reviewedAt: '2026-08-05T09:00:00.000Z',
};

const judged: QueuedReview = {
  ...visit,
  status: 'rejected',
  reviewNote: 'spam',
  reviewedAt: '2026-08-05T09:00:00.000Z',
};

describe('AdminPage', () => {
  it('세션이 없으면 로그인 화면을 보여준다', async () => {
    setup();

    expect(await screen.findByRole('heading', { name: '관리자 전용이에요' })).toBeInTheDocument();
  });

  it('확인이 끝나기 전에는 로그인 화면을 보여주지 않는다', () => {
    setup({ resume: () => new Promise(() => undefined) });

    // 먼저 번쩍 보여주면 이미 로그인한 사람이 로그아웃된 줄 압니다.
    expect(screen.getByText('확인하는 중…')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: '관리자 전용이에요' })).not.toBeInTheDocument();
  });

  it('저장해둔 토큰이 있으면 바로 줄을 보여준다', async () => {
    setup({ resume: async () => session });

    expect(await screen.findByRole('heading', { name: 'Scenery' })).toBeInTheDocument();
  });

  it('메일 링크로 돌아오면 그 토큰을 먼저 쓴다', async () => {
    const resume = vi.fn(async () => null);
    setup({ fromUrl: () => session, resume });

    // 링크로 왔다면 그게 가장 최신입니다.
    expect(await screen.findByRole('heading', { name: 'Scenery' })).toBeInTheDocument();
    expect(resume).not.toHaveBeenCalled();
  });

  it('메일 링크로 받은 토큰을 저장한다', async () => {
    setup({ fromUrl: () => session });

    await screen.findByRole('heading', { name: 'Scenery' });
    // 다음에 열 때 다시 메일을 받게 하면 아무도 쓰지 않습니다.
    expect(window.localStorage.getItem('london-playtime.admin-refresh')).toBe('갱신');
  });

  it('세션이 만료되면 로그인으로 되돌린다', async () => {
    setup({
      resume: async () => session,
      makeApi: () => ({
        fetchQueue: async () => ({ ok: false, message: '다시 로그인해 주세요.', expired: true }),
        decide: async () => ({ ok: true, value: undefined }),
        ...quietReviews,
      }),
    });

    expect(await screen.findByRole('heading', { name: '관리자 전용이에요' })).toBeInTheDocument();
  });

  it('목록을 못 가져오면 다시 시도할 수 있다', async () => {
    const fetchQueue = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, message: '목록을 가져오지 못했어요.' })
      .mockResolvedValue({ ok: true, value: [pending] });

    setup({
      resume: async () => session,
      makeApi: () => ({ fetchQueue, decide: async () => ({ ok: true, value: undefined }), ...quietReviews }),
    });

    // 만료가 아닌 실패는 로그인으로 되돌리지 않습니다. 다시 로그인해도
    // 같은 일이 반복될 뿐입니다.
    expect(await screen.findByRole('alert')).toHaveTextContent('목록을 가져오지 못했어요.');
    await userEvent.click(screen.getByRole('button', { name: '다시 시도' }));
    expect(await screen.findByRole('heading', { name: 'Scenery' })).toBeInTheDocument();
  });

  it('판정하면 목록을 다시 받아온다', async () => {
    const fetchQueue = vi.fn(async () => ({ ok: true as const, value: [pending] }));
    setup({
      resume: async () => session,
      makeApi: () => ({ fetchQueue, decide: async () => ({ ok: true, value: undefined }), ...quietReviews }),
    });

    await screen.findByRole('heading', { name: 'Scenery' });
    await userEvent.click(screen.getByRole('button', { name: '승인' }));

    expect(fetchQueue.mock.calls.length).toBeGreaterThan(1);
  });

  it('로그아웃하면 저장된 토큰을 지운다', async () => {
    setup({ fromUrl: () => session });

    await screen.findByRole('heading', { name: 'Scenery' });
    await userEvent.click(screen.getByRole('button', { name: '로그아웃' }));

    expect(window.localStorage.getItem('london-playtime.admin-refresh')).toBeNull();
    expect(await screen.findByRole('heading', { name: '관리자 전용이에요' })).toBeInTheDocument();
  });

  it('설정이 빠져 있으면 그렇게 말한다', () => {
    setup({ config: null });

    // 로그인 화면을 보여주면 눌러도 아무 일이 안 일어나는 이유를 알 수 없습니다.
    expect(screen.getByText(/설정이 빠져 있어요/)).toBeInTheDocument();
  });

  it('deps가 매번 새 객체로 와도 목록을 한 번만 부른다', async () => {
    const fetchQueue = vi.fn(async () => ({ ok: true as const, value: [pending] }));
    const makeApi = () => ({
      fetchQueue,
      decide: async () => ({ ok: true as const, value: undefined }),
      ...quietReviews,
    });

    // 부르는 쪽이 인라인 객체를 넘기는 상황입니다. 이걸 막지 않으면
    // load가 매번 새로 만들어지고, 효과가 다시 돌고, 상태가 바뀌어 또
    // 렌더되고... 화면이 "불러오는 중"에서 영영 멈춥니다.
    const view = render(
      <AdminPage deps={deps({ resume: async () => session, makeApi })} />,
    );
    await screen.findByRole('heading', { name: 'Scenery' });

    view.rerender(<AdminPage deps={deps({ resume: async () => session, makeApi })} />);
    view.rerender(<AdminPage deps={deps({ resume: async () => session, makeApi })} />);

    expect(fetchQueue).toHaveBeenCalledTimes(1);
  });

  it('열면 장소 줄이 먼저다', async () => {
    setup({ resume: async () => session });

    await screen.findByRole('heading', { name: 'Scenery' });
    // 지도에 안 올라간 장소가 밀리면 제출한 사람이 가장 오래 기다립니다.
    expect(screen.getByRole('tab', { name: '장소' })).toHaveAttribute('aria-selected', 'true');
  });

  it('후기 탭으로 옮기면 후기 줄을 물어온다', async () => {
    const fetchReviews = vi.fn(async () => ({ ok: true as const, value: [visit] }));
    setup({
      resume: async () => session,
      makeApi: () => ({
        fetchQueue: async () => ({ ok: true, value: [pending] }),
        decide: async () => ({ ok: true, value: undefined }),
        fetchReviews,
        decideReview: async () => ({ ok: true, value: undefined }),
        fetchEdits: async () => ({ ok: true, value: [] }),
        decideEdit: async () => ({ ok: true, value: undefined }),
        revise: async () => ({ ok: true as const, value: undefined }),
      }),
    });
    await screen.findByRole('heading', { name: 'Scenery' });

    await userEvent.click(screen.getByRole('tab', { name: '후기' }));

    /*
     * 탭을 열 때 물어옵니다. 처음에 둘 다 받아두면 판정 한 번마다 안 보는
     * 줄까지 다시 받게 되고, 그 줄은 폰에서 늘 낭비입니다.
     */
    expect(fetchReviews).toHaveBeenCalledWith('pending');
    expect(await screen.findByText(/기저귀 갈이대가 생겼어요/)).toBeInTheDocument();
  });

  it('탭을 옮기면 앞 탭의 카드는 사라진다', async () => {
    setup({
      resume: async () => session,
      makeApi: () => ({
        fetchQueue: async () => ({ ok: true, value: [pending] }),
        decide: async () => ({ ok: true, value: undefined }),
        fetchReviews: async () => ({ ok: true, value: [visit] }),
        decideReview: async () => ({ ok: true, value: undefined }),
        fetchEdits: async () => ({ ok: true, value: [] }),
        decideEdit: async () => ({ ok: true, value: undefined }),
        revise: async () => ({ ok: true as const, value: undefined }),
      }),
    });
    await screen.findByRole('heading', { name: 'Scenery' });

    await userEvent.click(screen.getByRole('tab', { name: '후기' }));
    await screen.findByText(/기저귀 갈이대가 생겼어요/);

    /*
     * 장소 카드와 후기 카드는 판정 버튼이 같은 자리에 같은 이름으로 있습니다.
     * 둘이 겹쳐 남으면 어느 것을 판정하는지 모른 채 누르게 됩니다.
     */
    expect(screen.queryByRole('button', { name: '이 자리가 맞아요' })).not.toBeInTheDocument();
  });

  it('정정 탭으로 옮기면 정정 줄을 물어온다', async () => {
    const fetchEdits = vi.fn(async () => ({ ok: true as const, value: [correction] }));
    setup({
      resume: async () => session,
      makeApi: () => ({
        fetchQueue: async () => ({ ok: true, value: [pending] }),
        decide: async () => ({ ok: true, value: undefined }),
        fetchReviews: async () => ({ ok: true, value: [] }),
        decideReview: async () => ({ ok: true, value: undefined }),
        fetchEdits,
        decideEdit: async () => ({ ok: true, value: undefined }),
        revise: async () => ({ ok: true as const, value: undefined }),
      }),
    });
    await screen.findByRole('heading', { name: 'Scenery' });

    await userEvent.click(screen.getByRole('tab', { name: '정정' }));

    expect(fetchEdits).toHaveBeenCalledWith('pending');
    // 무엇이 무엇으로 바뀌는지가 카드까지 전해져야 합니다.
    expect(await screen.findByText('하이체어')).toBeInTheDocument();
  });

  it('정정 승인은 무엇을 반영할지까지 실어 보낸다', async () => {
    const decideEdit = vi.fn(async () => ({ ok: true as const, value: undefined }));
    setup({
      resume: async () => session,
      makeApi: () => ({
        fetchQueue: async () => ({ ok: true, value: [pending] }),
        decide: async () => ({ ok: true, value: undefined }),
        fetchReviews: async () => ({ ok: true, value: [] }),
        decideReview: async () => ({ ok: true, value: undefined }),
        fetchEdits: async () => ({ ok: true, value: [correction] }),
        decideEdit,
        revise: async () => ({ ok: true as const, value: undefined }),
      }),
    });
    await screen.findByRole('heading', { name: 'Scenery' });
    await userEvent.click(screen.getByRole('tab', { name: '정정' }));
    await screen.findByText('하이체어');

    await userEvent.click(screen.getByRole('button', { name: '승인' }));

    /*
     * placeId가 함께 가야 서버가 반영 직전에 그 장소를 다시 읽습니다.
     * from은 pending입니다 -- 대기 줄에 있던 것만 판정하니까요.
     */
    expect(decideEdit).toHaveBeenCalledWith({
      id: 'e1',
      placeId: 'a',
      from: 'pending',
      decision: 'approve',
      applyKeys: ['highChair'],
      applyCategory: false,
      applyLocation: false,
    });
  });

  it('정정을 반영하면 줄을 다시 받아온다', async () => {
    const fetchEdits = vi.fn(async () => ({ ok: true as const, value: [correction] }));
    setup({
      resume: async () => session,
      makeApi: () => ({
        fetchQueue: async () => ({ ok: true, value: [pending] }),
        decide: async () => ({ ok: true, value: undefined }),
        fetchReviews: async () => ({ ok: true, value: [] }),
        decideReview: async () => ({ ok: true, value: undefined }),
        fetchEdits,
        decideEdit: async () => ({ ok: true, value: undefined }),
        revise: async () => ({ ok: true as const, value: undefined }),
      }),
    });
    await screen.findByRole('heading', { name: 'Scenery' });
    await userEvent.click(screen.getByRole('tab', { name: '정정' }));
    await screen.findByText('하이체어');
    const before = fetchEdits.mock.calls.length;

    await userEvent.click(screen.getByRole('button', { name: '승인' }));

    /*
     * 반영된 값이 다음 카드의 "지금 값"으로 들어가야, 같은 속성을 고치려는
     * 다음 제안이 그새 바뀐 줄로 제대로 걸립니다. 안 받아오면 방금 반영한
     * 것을 모른 채 판정하게 됩니다.
     */
    expect(fetchEdits.mock.calls.length).toBeGreaterThan(before);
  });

  it('정정 판정이 실패하면 그렇게 말한다', async () => {
    setup({
      resume: async () => session,
      makeApi: () => ({
        fetchQueue: async () => ({ ok: true, value: [pending] }),
        decide: async () => ({ ok: true, value: undefined }),
        fetchReviews: async () => ({ ok: true, value: [] }),
        decideReview: async () => ({ ok: true, value: undefined }),
        fetchEdits: async () => ({ ok: true, value: [correction] }),
        decideEdit: async () => ({ ok: false, message: '그 장소가 지금 지도에 없어요.' }),
        revise: async () => ({ ok: true as const, value: undefined }),
      }),
    });
    await screen.findByRole('heading', { name: 'Scenery' });
    await userEvent.click(screen.getByRole('tab', { name: '정정' }));
    await screen.findByText('하이체어');

    await userEvent.click(screen.getByRole('button', { name: '승인' }));

    // 조용히 넘어가면 관리자는 반영된 줄 알고, 지도는 그대로입니다.
    expect(await screen.findByRole('alert')).toHaveTextContent('그 장소가 지금 지도에 없어요.');
  });

  it('후기 판정도 후기 쪽으로 보낸다', async () => {
    const decideReview = vi.fn(async () => ({ ok: true as const, value: undefined }));
    const decide = vi.fn(async () => ({ ok: true as const, value: undefined }));
    setup({
      resume: async () => session,
      makeApi: () => ({
        fetchQueue: async () => ({ ok: true, value: [pending] }),
        decide,
        fetchReviews: async () => ({ ok: true, value: [visit] }),
        decideReview,
        fetchEdits: async () => ({ ok: true, value: [] }),
        decideEdit: async () => ({ ok: true, value: undefined }),
        revise: async () => ({ ok: true as const, value: undefined }),
      }),
    });
    await screen.findByRole('heading', { name: 'Scenery' });
    await userEvent.click(screen.getByRole('tab', { name: '후기' }));
    await screen.findByText(/기저귀 갈이대가 생겼어요/);

    await userEvent.click(screen.getByRole('button', { name: '승인' }));

    // 장소 쪽으로 가면 서버가 그 id를 장소 표에서 찾다가 못 찾습니다.
    expect(decideReview).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'r1', decision: 'approve' }),
    );
    expect(decide).not.toHaveBeenCalled();
  });
});

/*
 * 처리한 것.
 *
 * 서버에는 처음부터 있던 줄인데 화면에서 아무도 부르지 않았습니다. 그래서
 * 문 닫았다고 잘못 내린 장소를 되살릴 길이 데이터베이스밖에 없었습니다.
 */
describe('AdminPage 처리한 것', () => {
  const api = (overrides: Record<string, unknown> = {}) => ({
    fetchQueue: vi.fn(async (kind: 'pending' | 'reviewed') => ({
      ok: true as const,
      value: kind === 'reviewed' ? [retired] : [pending],
    })),
    decide: vi.fn(async () => ({ ok: true as const, value: undefined })),
    fetchReviews: vi.fn(async (kind: 'pending' | 'reviewed') => ({
      ok: true as const,
      value: kind === 'reviewed' ? [judged] : [visit],
    })),
    decideReview: vi.fn(async () => ({ ok: true as const, value: undefined })),
    fetchEdits: vi.fn(async () => ({ ok: true as const, value: [] })),
    decideEdit: vi.fn(async () => ({ ok: true as const, value: undefined })),
    ...overrides,
  });

  /** 로그인해서 장소 대기 줄까지 온 상태. 여기서부터가 매번 같습니다. */
  const enter = async (overrides: Record<string, unknown> = {}) => {
    const fake = api(overrides);
    setup({ resume: async () => session, makeApi: () => fake as never });
    await screen.findByRole('heading', { name: 'Scenery' });
    return fake;
  };

  it('처리한 것을 누르면 처리한 줄을 물어온다', async () => {
    const fake = await enter();

    await userEvent.click(screen.getByRole('button', { name: '처리한 것' }));

    expect(fake.fetchQueue).toHaveBeenCalledWith('reviewed');
    expect(await screen.findByText(/내렸어요 · 문 닫음/)).toBeInTheDocument();
  });

  it('처리한 것을 훑는 동안에는 판정 카드가 없다', async () => {
    await enter();

    await userEvent.click(screen.getByRole('button', { name: '처리한 것' }));
    await screen.findByRole('list', { name: '처리한 것' });

    // 판정은 카드를 제대로 보고 하는 일입니다. 훑어보는 목록에서 승인
    // 버튼이 같이 보이면 한 번의 실수로 지도에 올라갑니다.
    expect(screen.queryByRole('button', { name: '승인' })).not.toBeInTheDocument();
  });

  it('대기 줄로 돌아오면 다시 대기를 물어온다', async () => {
    const fake = await enter();
    await userEvent.click(screen.getByRole('button', { name: '처리한 것' }));
    await screen.findByRole('list', { name: '처리한 것' });

    await userEvent.click(screen.getByRole('button', { name: '대기 줄로' }));

    expect(fake.fetchQueue).toHaveBeenLastCalledWith('pending');
    expect(await screen.findByRole('heading', { name: 'Scenery' })).toBeInTheDocument();
  });

  it('탭을 옮겨도 처리한 것을 보는 중이면 그 줄을 물어온다', async () => {
    const fake = await enter();
    await userEvent.click(screen.getByRole('button', { name: '처리한 것' }));
    await screen.findByRole('list', { name: '처리한 것' });

    await userEvent.click(screen.getByRole('tab', { name: '후기' }));

    // 탭은 무엇을 보는지, 이 전환은 어느 줄을 보는지입니다. 탭을 옮겼다고
    // 대기 줄로 돌아가면 훑던 자리를 잃습니다.
    expect(fake.fetchReviews).toHaveBeenCalledWith('reviewed');
    expect(await screen.findByText(/내렸어요 · 광고·스팸/)).toBeInTheDocument();
  });

  /** 지도에 올라가 있는 장소. 내릴 수 있어야 하는 바로 그 줄입니다. */
  const onMap: PlaceRecord = {
    ...pending,
    status: 'approved',
    reviewedAt: '2026-08-05T09:00:00.000Z',
  };

  /** 처리한 줄에 올라간 장소가 있는 상태로 들어갑니다. */
  const enterWithApproved = async () => {
    const fake = await enter({
      fetchQueue: vi.fn(async (kind: 'pending' | 'reviewed') => ({
        ok: true as const,
        value: kind === 'reviewed' ? [onMap] : [pending],
      })),
    });
    await userEvent.click(screen.getByRole('button', { name: '처리한 것' }));
    await screen.findByRole('list', { name: '처리한 것' });
    return fake;
  };

  it('올라간 장소를 지도에서 내린다', async () => {
    const fake = await enterWithApproved();

    await userEvent.click(screen.getByRole('button', { name: '지도에서 내리기' }));
    await userEvent.click(screen.getByRole('button', { name: '정말 내릴까요?' }));

    /*
     * 사유는 retired로 고정입니다. 나머지 셋은 전부 "왜 안 올렸나"인데,
     * 이미 올린 것을 내리는 이유는 그 셋과 결이 다릅니다.
     */
    expect(fake.decide).toHaveBeenCalledWith({
      id: onMap.id,
      from: 'approved',
      decision: 'reject',
      reason: 'retired',
    });
  });

  it('내린 뒤에는 줄을 다시 받아온다', async () => {
    const fake = await enterWithApproved();
    const before = fake.fetchQueue.mock.calls.length;

    await userEvent.click(screen.getByRole('button', { name: '지도에서 내리기' }));
    await userEvent.click(screen.getByRole('button', { name: '정말 내릴까요?' }));

    // 내린 건이 목록에 남아 있으면 한 번 더 누를 수 있고, 그 두 번째는
    // 409로 떨어집니다.
    await waitFor(() => expect(fake.fetchQueue.mock.calls.length).toBeGreaterThan(before));
  });

  it('내리지 못하면 그렇게 말한다', async () => {
    const fake = await enterWithApproved();
    fake.decide.mockResolvedValueOnce({ ok: false, message: '이 건은 이미 처리했어요.' } as never);

    await userEvent.click(screen.getByRole('button', { name: '지도에서 내리기' }));
    await userEvent.click(screen.getByRole('button', { name: '정말 내릴까요?' }));

    // 실패를 삼키면 지도에서 내려간 줄 알고 돌아갑니다.
    expect(await screen.findByRole('alert')).toHaveTextContent('이 건은 이미 처리했어요.');
  });

  it('되돌리기는 판정하기 전으로 보낸다', async () => {
    const fake = await enter();
    await userEvent.click(screen.getByRole('button', { name: '처리한 것' }));
    await screen.findByRole('list', { name: '처리한 것' });

    await userEvent.click(screen.getByRole('button', { name: '대기 줄로 되돌리기' }));

    /*
     * from은 지금 그 줄의 상태입니다. 서버는 지금도 이것과 같을 때만
     * 바꿉니다 -- 다른 데서 이미 되돌렸으면 여기 누른 것은 통하지 않아야
     * 합니다.
     */
    expect(fake.decide).toHaveBeenCalledWith({
      id: 'a',
      from: 'rejected',
      decision: 'undo',
    });
  });

  it('되돌리면 목록을 다시 받아온다', async () => {
    const fake = await enter();
    await userEvent.click(screen.getByRole('button', { name: '처리한 것' }));
    await screen.findByRole('list', { name: '처리한 것' });
    fake.fetchQueue.mockClear();

    await userEvent.click(screen.getByRole('button', { name: '대기 줄로 되돌리기' }));

    // 되돌린 건이 목록에 남아 있으면 한 번 더 누를 수 있고, 그 두 번째는
    // 409로 떨어집니다.
    expect(fake.fetchQueue).toHaveBeenCalledWith('reviewed');
  });

  it('되돌리기가 실패하면 그렇게 말한다', async () => {
    await enter({
      decide: vi.fn(async () => ({ ok: false as const, message: '이 건은 이미 처리했어요.' })),
    });
    await userEvent.click(screen.getByRole('button', { name: '처리한 것' }));
    await screen.findByRole('list', { name: '처리한 것' });

    await userEvent.click(screen.getByRole('button', { name: '대기 줄로 되돌리기' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('이 건은 이미 처리했어요.');
  });

  it('후기 되돌리기는 후기 쪽으로 보낸다', async () => {
    const fake = await enter();
    await userEvent.click(screen.getByRole('button', { name: '처리한 것' }));
    await userEvent.click(screen.getByRole('tab', { name: '후기' }));
    await screen.findByText(/내렸어요 · 광고·스팸/);

    await userEvent.click(screen.getByRole('button', { name: '대기 줄로 되돌리기' }));

    // 장소 쪽으로 가면 서버가 그 id를 장소 표에서 찾다가 못 찾습니다.
    expect(fake.decideReview).toHaveBeenCalledWith({
      id: 'r1',
      from: 'rejected',
      decision: 'undo',
    });
    expect(fake.decide).not.toHaveBeenCalled();
  });
});
