import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { INITIAL_ATTRIBUTES, INITIAL_CATEGORIES } from '../shared/taxonomy';
import type { ValidatedDraft } from '../shared/validateDraft';
import { SubmitFlow } from './SubmitFlow';
import type { SubmitResult } from './submitPlace';
import { readDraft, writeDraft } from './draftStorage';

const fakeStorage = (): Storage => {
  const items = new Map<string, string>();
  return {
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => void items.set(key, value),
    removeItem: (key) => void items.delete(key),
    clear: () => items.clear(),
    key: () => null,
    get length() {
      return items.size;
    },
  };
};

/** 기본은 성공입니다. 실패나 지연은 테스트가 따로 넘깁니다. */
const succeeds = async (): Promise<SubmitResult> => ({ ok: true });

const setup = (
  storage: Storage = fakeStorage(),
  send: (draft: ValidatedDraft) => Promise<SubmitResult> = succeeds,
) => {
  // 무엇을 넘겨받든 감싸 둡니다. 그래야 몇 번 불렸는지도 함께 볼 수 있습니다.
  const onSubmit = vi.fn(send);
  const onCancel = vi.fn();
  render(
    <SubmitFlow
      categories={INITIAL_CATEGORIES}
      definitions={INITIAL_ATTRIBUTES}
      onSubmit={onSubmit}
      onCancel={onCancel}
      storage={storage}
      renderMap={() => <div>지도 자리</div>}
    />,
  );
  return { onSubmit, onCancel, storage };
};

const next = () => userEvent.click(screen.getByRole('button', { name: /다음|보내기|다시 보내기/ }));

/** 2단계를 통과할 만큼 채웁니다. */
const fillBasics = async () => {
  await userEvent.type(screen.getByLabelText('장소 이름'), 'Young V&A');
  await userEvent.click(screen.getByRole('radio', { name: /뮤지엄·갤러리/ }));
  await userEvent.type(screen.getByLabelText('왜 좋았나요'), '전시가 아이 눈높이에 맞아요.');
};
const back = () => userEvent.click(screen.getByRole('button', { name: /이전|그만두기/ }));

/** 위치 단계를 통과한 상태로 시작하기 위한 초안입니다. */
const withLocation = () => {
  const storage = fakeStorage();
  writeDraft(storage, {
    location: { lat: 51.5296, lng: -0.0553 },
    address: 'E2 9PA',
    name: '',
    categorySlug: '',
    summary: '',
    attributes: {},
  });
  return storage;
};

describe('SubmitFlow', () => {
  it('위치부터 묻는다', () => {
    setup();

    // 제출이 일어나는 가장 흔한 순간은 "지금 이 카페에 앉아 있다"입니다.
    // 가장 어려운 항목을 동기가 가장 높을 때 처리합니다.
    expect(screen.getByRole('heading', { name: '어디예요?' })).toBeInTheDocument();
  });

  it('위치를 안 정하면 다음으로 넘어가지 않는다', async () => {
    setup();

    await next();

    expect(screen.getByRole('heading', { name: '어디예요?' })).toBeInTheDocument();
    expect(screen.getByText('지도에서 위치를 먼저 정해주세요.')).toBeInTheDocument();
  });

  it('적는 도중에는 오류를 띄우지 않는다', async () => {
    setup();

    await userEvent.type(screen.getByLabelText('주소 또는 우편번호'), 'E');

    // 아직 틀리지 않은 사람에게 틀렸다고 말하는 셈이 됩니다.
    expect(screen.queryByText(/적어주세요/)).not.toBeInTheDocument();
  });

  it('고치는 대로 오류가 사라진다', async () => {
    setup(withLocation());
    await next();
    await next();

    expect(screen.getByText('장소 이름이 필요해요.')).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText('장소 이름'), 'Y');

    // 이미 고쳤는데 빨간 글씨가 남아 있으면 무엇이 문제인지 알 수 없습니다.
    expect(screen.queryByText('장소 이름이 필요해요.')).not.toBeInTheDocument();
  });

  it('위치를 정했으면 다음 단계로 간다', async () => {
    setup(withLocation());

    await next();

    expect(screen.getByRole('heading', { name: '어떤 곳이에요?' })).toBeInTheDocument();
  });

  it('이전으로 돌아가면 적은 것이 남아 있다', async () => {
    setup(withLocation());
    await next();
    await userEvent.type(screen.getByLabelText('장소 이름'), 'Young V&A');

    await back();
    await next();

    expect(screen.getByLabelText('장소 이름')).toHaveValue('Young V&A');
  });

  it('첫 단계에서 뒤로 가면 폼을 닫는다', async () => {
    const { onCancel } = setup();

    await back();

    expect(onCancel).toHaveBeenCalled();
  });

  it('적는 대로 저장한다', async () => {
    const { storage } = setup();

    await userEvent.type(screen.getByLabelText('주소 또는 우편번호'), 'E8');

    // 전화가 오거나 지하로 들어가도 적은 것이 남아야 합니다.
    expect(readDraft(storage).address).toBe('E8');
  });

  it('다시 열면 적다 만 곳에서 이어진다', () => {
    setup(withLocation());

    expect(screen.getByLabelText('주소 또는 우편번호')).toHaveValue('E2 9PA');
  });

  it('속성을 하나도 안 채워도 보낼 수 있다', async () => {
    const { onSubmit } = setup(withLocation());
    await next();
    await userEvent.type(screen.getByLabelText('장소 이름'), 'Young V&A');
    await userEvent.click(screen.getByRole('radio', { name: /뮤지엄·갤러리/ }));
    await userEvent.type(
      screen.getByLabelText('왜 좋았나요'),
      '아이가 직접 만지고 놀 수 있는 전시가 많아요.',
    );
    await next();

    await next();

    // 채우라고 붙잡으면 아무것도 안 들어옵니다.
    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'Young V&A', categorySlug: 'museum', attributes: {} }),
    );
  });

  it('보낸 뒤에는 적어둔 것을 지운다', async () => {
    const storage = withLocation();
    const { onSubmit } = setup(storage);
    await next();
    await userEvent.type(screen.getByLabelText('장소 이름'), 'Young V&A');
    await userEvent.click(screen.getByRole('radio', { name: /뮤지엄·갤러리/ }));
    await userEvent.type(screen.getByLabelText('왜 좋았나요'), '전시가 아이 눈높이에 맞아요.');
    await next();
    await next();

    // 다음 사람이 폼을 열었을 때 남의 초안이 떠 있으면 안 됩니다.
    expect(onSubmit).toHaveBeenCalled();
    expect(readDraft(storage).name).toBe('');
  });

  it('마지막 단계에서 즉시 올라가지 않는다고 알린다', async () => {
    setup(withLocation());
    await next();
    await userEvent.type(screen.getByLabelText('장소 이름'), 'Young V&A');
    await userEvent.click(screen.getByRole('radio', { name: /뮤지엄·갤러리/ }));
    await userEvent.type(screen.getByLabelText('왜 좋았나요'), '전시가 아이 눈높이에 맞아요.');

    await next();

    // 보낸 뒤에 알려주면 지도에서 자기 장소를 찾다가 실패한 줄 알고 다시 보냅니다.
    const note = screen.getByText('관리자 확인 후 지도에 올라가요.');
    expect(note).toBeInTheDocument();

    // 누르기 전에 읽어야 하는 말이므로 버튼보다 앞에 있어야 합니다.
    const send = screen.getByRole('button', { name: '보내기' });
    expect(note.compareDocumentPosition(send) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('보내는 동안 다시 누르지 못하게 한다', async () => {
    let release = () => {};
    const slow = vi.fn(
      (): Promise<SubmitResult> =>
        new Promise((resolve) => {
          release = () => resolve({ ok: true });
        }),
    );
    const { onSubmit: sent } = setup(withLocation(), slow);
    await next();
    await fillBasics();
    await next();

    await next();

    // 아무 반응이 없는 버튼은 반드시 다시 눌립니다. 그러면 같은 장소가
    // 승인 대기 줄에 두 번 쌓이는데, 근처 중복 안내로도 못 막습니다.
    const button = screen.getByRole('button', { name: '보내는 중…' });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute('aria-busy', 'true');
    await userEvent.click(button);
    expect(sent).toHaveBeenCalledTimes(1);

    release();
  });

  it('보내고 나면 무엇이 접수됐는지 알려준다', async () => {
    setup(withLocation());
    await next();
    await fillBasics();
    await next();

    await next();

    // 성공과 실패가 화면에서 똑같으면(둘 다 폼이 닫힘) 못 보낸 사람이
    // 등록됐다고 믿고 돌아갑니다.
    expect(await screen.findByText('고마워요. 잘 받았어요.')).toBeInTheDocument();
    expect(screen.getByText('Young V&A')).toBeInTheDocument();
    expect(screen.getByText(/보통 하루 안에요/)).toBeInTheDocument();
  });

  it('실패하면 적은 것을 지우지 않고 그대로 둔다', async () => {
    const storage = withLocation();
    const failing = async (): Promise<SubmitResult> => ({ ok: false, message: '연결이 끊겼어요.' });
    setup(storage, failing);
    await next();
    await fillBasics();
    await next();

    await next();

    // 못 보냈는데 적은 것만 사라지면 그 사람은 다시 쓰지 않습니다.
    expect(await screen.findByRole('alert')).toHaveTextContent('연결이 끊겼어요.');
    expect(readDraft(storage).name).toBe('Young V&A');
    expect(screen.getByRole('button', { name: '다시 보내기' })).toBeInTheDocument();
  });

  it('실패한 뒤 다시 보낼 수 있다', async () => {
    let succeed = false;
    const flaky = async (): Promise<SubmitResult> =>
      succeed ? { ok: true } : { ok: false, message: '연결이 끊겼어요.' };
    setup(withLocation(), flaky);
    await next();
    await fillBasics();
    await next();
    await next();

    succeed = true;
    await userEvent.click(screen.getByRole('button', { name: '다시 보내기' }));

    expect(await screen.findByText('고마워요. 잘 받았어요.')).toBeInTheDocument();
  });

  it('앞 단계 값이 무너져 있으면 마지막에 잡아낸다', async () => {
    const storage = fakeStorage();
    writeDraft(storage, {
      location: { lat: 51.5296, lng: -0.0553 },
      address: 'E2 9PA',
      name: 'Young V&A',
      categorySlug: 'museum',
      // 열 자 미만이라 통과하지 못합니다.
      summary: '좋아요',
      attributes: {},
    });
    const { onSubmit } = setup(storage);
    await next();
    await next();

    await next();

    // 앞 단계를 지나온 뒤에도 값은 바뀔 수 있습니다. 보내기 직전에 전부 다시 봅니다.
    expect(onSubmit).not.toHaveBeenCalled();
  });
});
