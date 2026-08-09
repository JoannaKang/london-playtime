import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { PlaceDraft } from '../shared/placeDraft';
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

const next = () =>
  userEvent.click(screen.getByRole('button', { name: /다음|보내기|다시 보내기/ }));
const back = () => userEvent.click(screen.getByRole('button', { name: /이전|그만두기/ }));

/** 저장소에 초안을 심어 그 단계까지 통과한 상태로 시작합니다. */
const seed = (partial: Partial<PlaceDraft> = {}) => {
  const storage = fakeStorage();
  writeDraft(storage, {
    location: null,
    address: '',
    name: '',
    categorySlug: '',
    summary: '',
    link: '',
    attributes: {},
    ...partial,
  });
  return storage;
};

const NAMED = {
  name: 'Young V&A',
  categorySlug: 'museum',
  summary: '아이가 직접 만지고 놀 수 있는 전시가 많아요.',
};
const PLACED = { location: { lat: 51.5296, lng: -0.0553 }, address: 'E2 9PA' };

/** 마지막 단계(지도 확인)까지 갑니다. */
const goToLastStep = async () => {
  await next();
  await next();
};

describe('SubmitFlow', () => {
  it('아는 것부터 묻는다', () => {
    setup();

    // 위치를 먼저 물으면, 집에서 가본 곳을 떠올리며 넣는 사람은 이름은 알아도
    // 우편번호를 알 길이 없어 첫 화면부터 막힙니다.
    expect(screen.getByRole('heading', { name: '어떤 곳이에요?' })).toBeInTheDocument();
  });

  it('고른 카테고리에 맞는 핀 안내를 보여준다', () => {
    /*
     * 카테고리와 위치를 같은 화면에서 묻기 때문에 여기서 이미 알 수 있습니다.
     *
     * LocationStep만 따로 시험하면 이 연결이 빠져도 통과합니다. 그 테스트는
     * 문구를 프롭으로 직접 넣으니까요. 정의에서 화면까지 실제로 이어지는지는
     * 여기서만 볼 수 있습니다.
     */
    setup(seed({ ...PLACED, categorySlug: 'park' }));

    expect(screen.getByText(/놀이터 자리에 맞춰주세요/)).toBeInTheDocument();
    expect(screen.queryByText(/가게 입구/)).not.toBeInTheDocument();
  });

  it('이름과 위치를 한 화면에서 묻는다', () => {
    setup();

    // 둘은 같은 질문의 두 조각입니다. 떨어져 있으면 적은 이름과 주소로
    // 지도에서 찾아주는 연결이 끊깁니다.
    expect(screen.getByRole('heading', { name: '어떤 곳이에요?' })).toBeInTheDocument();
    expect(screen.getByLabelText('장소 이름')).toBeInTheDocument();
    expect(screen.getByLabelText('주소 또는 우편번호')).toBeInTheDocument();
  });

  it('이름 다음이 찾기, 그다음이 주소와 지도, 카테고리는 그 뒤다', () => {
    render(
      <SubmitFlow
        categories={INITIAL_CATEGORIES}
        definitions={INITIAL_ATTRIBUTES}
        onSubmit={async () => ({ ok: true as const })}
        onCancel={vi.fn()}
        storage={fakeStorage()}
        renderMap={() => <div>지도 자리</div>}
        findPlace={vi.fn()}
      />,
    );

    /*
     * 이 순서가 이 화면의 전부입니다.
     *
     * 예전에는 지도가 카테고리 칩과 추천 이유 뒤에 있어서, 402px 화면에서
     * 첫 화면에 51px만 보였습니다. 핀은 늘 화면 밖에 있었고 "현재 위치로
     * 놓기"를 눌러도 아무 일이 없는 것처럼 보였습니다.
     */
    /*
     * 찾기 버튼이 이름 바로 아래입니다. 주소 칸 밑에 두면 문구를 뭘로
     * 바꿔도 눈은 주소를 가리킵니다 -- 근접성이 라벨보다 셉니다.
     */
    const order = [
      screen.getByLabelText('장소 이름'),
      screen.getByRole('button', { name: '장소 이름으로 구글에서 찾기' }),
      screen.getByLabelText('주소 또는 우편번호'),
      screen.getByText('지도 자리'),
      screen.getByRole('radiogroup', { name: '어떤 곳인가요' }),
      screen.getByLabelText('왜 좋았나요'),
    ];

    for (let i = 1; i < order.length; i += 1) {
      expect(
        order[i - 1].compareDocumentPosition(order[i]) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
    }
  });

  it('제목이 단계마다 하나다', () => {
    setup();

    /*
     * 한 단계에 h2가 둘이면 단계가 바뀔 때 포커스를 옮기는 코드가 첫 번째만
     * 잡습니다. 화면을 안 보는 사람에게는 두 번째 제목이 없는 것과 같습니다.
     */
    expect(screen.getAllByRole('heading', { level: 2 })).toHaveLength(1);
  });

  it('마지막에는 무엇을 보내는지 다시 보여준다', async () => {
    setup(seed({ ...NAMED, ...PLACED }));

    await goToLastStep();

    expect(screen.getByRole('heading', { name: '이대로 보낼까요?' })).toBeInTheDocument();
    expect(screen.getByText('Young V&A')).toBeInTheDocument();
  });

  it('확인 화면에서 고치기를 누르면 그 단계로 돌아간다', async () => {
    setup(seed({ ...NAMED, ...PLACED }));
    await goToLastStep();

    await userEvent.click(screen.getByRole('button', { name: '고치기: 왜 좋았나요' }));

    expect(screen.getByLabelText('왜 좋았나요')).toHaveValue(NAMED.summary);
  });

  it('단계를 넘기면 새 단계의 제목으로 포커스를 옮긴다', async () => {
    setup(seed({ ...NAMED, ...PLACED }));

    await next();

    // 같은 상자를 계속 쓰기 때문에 스크롤 위치가 그대로 남습니다. 그러면
    // 다음 단계가 중간부터 보이고, 화면을 안 보는 사람은 단계가 바뀐 것도
    // 모른 채 이전 단계의 칸을 계속 훑습니다.
    expect(screen.getByRole('heading', { name: '부모가 궁금해할 것' })).toHaveFocus();
  });

  it('오류가 난 칸으로 포커스를 옮긴다', async () => {
    setup(seed({ ...PLACED, categorySlug: 'museum', summary: NAMED.summary }));

    await next();

    // 오류가 화면 밖에 뜨면 버튼을 눌러도 아무 일이 없는 것으로 보입니다.
    await waitFor(() => expect(screen.getByLabelText('장소 이름')).toHaveFocus());
  });

  it('이름을 안 적으면 다음으로 넘어가지 않는다', async () => {
    setup();

    await next();

    expect(screen.getByRole('heading', { name: '어떤 곳이에요?' })).toBeInTheDocument();
    expect(screen.getByText('장소 이름이 필요해요.')).toBeInTheDocument();
  });

  it('위치를 안 정하면 다음으로 넘어가지 않는다', async () => {
    setup(seed(NAMED));

    await next();

    // 이름만 알고 어디인지 모르는 장소는 지도에 찍을 수 없습니다.
    expect(screen.getByText('지도를 움직여 핀을 장소에 맞춰주세요.')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: '어떤 곳이에요?' })).toBeInTheDocument();
  });

  it('적는 도중에는 오류를 띄우지 않는다', async () => {
    setup();

    await userEvent.type(screen.getByLabelText('장소 이름'), 'Y');

    // 아직 틀리지 않은 사람에게 틀렸다고 말하는 셈이 됩니다.
    expect(screen.queryByText(/필요해요/)).not.toBeInTheDocument();
  });

  it('고치는 대로 오류가 사라진다', async () => {
    setup();
    await next();

    expect(screen.getByText('장소 이름이 필요해요.')).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText('장소 이름'), 'Y');

    // 이미 고쳤는데 빨간 글씨가 남아 있으면 무엇이 문제인지 알 수 없습니다.
    expect(screen.queryByText('장소 이름이 필요해요.')).not.toBeInTheDocument();
  });

  it('이전으로 돌아가면 적은 것이 남아 있다', async () => {
    setup(seed(NAMED));
    await next();

    await back();

    expect(screen.getByLabelText('장소 이름')).toHaveValue('Young V&A');
  });

  it('첫 단계에서 뒤로 가면 폼을 닫는다', async () => {
    const { onCancel } = setup();

    await back();

    expect(onCancel).toHaveBeenCalled();
  });

  it('Esc로도 닫는다', async () => {
    const { onCancel } = setup();

    await userEvent.keyboard('{Escape}');

    // 상세 시트는 Esc로 닫히는데 폼만 안 되면 규칙이 둘이 됩니다.
    // 적은 것은 보관되므로 닫아도 잃는 것이 없습니다.
    expect(onCancel).toHaveBeenCalled();
  });

  it('보내는 중에는 Esc로 닫히지 않는다', async () => {
    const never = (): Promise<SubmitResult> => new Promise(() => {});
    const { onCancel } = setup(seed({ ...NAMED, ...PLACED }), never);
    await goToLastStep();
    await next();

    await userEvent.keyboard('{Escape}');

    // 요청은 살아 있는데 화면만 사라지면 무슨 일이 일어났는지 알 수 없습니다.
    expect(onCancel).not.toHaveBeenCalled();
  });

  it('적는 대로 저장한다', async () => {
    const { storage } = setup();

    await userEvent.type(screen.getByLabelText('장소 이름'), 'Yo');

    // 전화가 오거나 지하로 들어가도 적은 것이 남아야 합니다.
    expect(readDraft(storage).name).toBe('Yo');
  });

  it('다시 열면 적다 만 곳에서 이어진다', () => {
    setup(seed(NAMED));

    expect(screen.getByLabelText('장소 이름')).toHaveValue('Young V&A');
  });

  it('속성을 하나도 안 채워도 보낼 수 있다', async () => {
    const { onSubmit } = setup(seed({ ...NAMED, ...PLACED }));
    await goToLastStep();

    await next();

    // 채우라고 붙잡으면 아무것도 안 들어옵니다.
    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'Young V&A', categorySlug: 'museum', attributes: {} }),
    );
  });

  it('보낸 뒤에는 적어둔 것을 지운다', async () => {
    const storage = seed({ ...NAMED, ...PLACED });
    setup(storage);
    await goToLastStep();

    await next();

    // 다음 사람이 폼을 열었을 때 남의 초안이 떠 있으면 안 됩니다.
    expect(await screen.findByText('고마워요. 잘 받았어요.')).toBeInTheDocument();
    expect(readDraft(storage).name).toBe('');
  });

  /*
   * 개인정보를 실제로 넘기는 순간이 「보내기」를 누를 때입니다. 넘긴 뒤에
   * 방침을 보여주면 늦습니다.
   */
  it('보내기 직전 화면에서 개인정보처리방침으로 갈 수 있다', async () => {
    setup(seed({ ...NAMED, ...PLACED }));
    await goToLastStep();

    const link = screen.getByRole('link', { name: '개인정보처리방침' });
    expect(link).toHaveAttribute('href', '/privacy');
    // 같은 탭에서 나가면 적던 폼이 닫힙니다.
    expect(link).toHaveAttribute('target', '_blank');
  });

  it('마지막 단계가 아니면 그 안내를 띄우지 않는다', () => {
    // 첫 단계에 붙이면 아직 아무것도 안 보낸 사람에게 보내는 이야기를 합니다.
    setup(seed({ ...NAMED, ...PLACED }));

    expect(screen.queryByRole('link', { name: '개인정보처리방침' })).toBeNull();
  });

  /*
   * 폼을 한 번 다 지나온 직후입니다. 어떤 칸이 없어서 아쉬웠는지를 아직
   * 기억하는 순간이라 서비스 의견을 여기서 받습니다.
   */
  it('보낸 뒤 화면에서 서비스 의견을 받는 링크를 준다', async () => {
    vi.stubEnv('VITE_FEEDBACK_FORM_URL', 'https://forms.gle/screenshot');
    setup(seed({ ...NAMED, ...PLACED }));
    await goToLastStep();

    await next();

    await screen.findByText('고마워요. 잘 받았어요.');
    expect(screen.getByRole('link', { name: /더 있으면 좋겠다/ })).toHaveAttribute(
      'href',
      'https://forms.gle/screenshot',
    );
    vi.unstubAllEnvs();
  });

  it('폼 주소가 없으면 보낸 뒤 화면에 링크를 안 그린다', async () => {
    setup(seed({ ...NAMED, ...PLACED }));
    await goToLastStep();

    await next();

    await screen.findByText('고마워요. 잘 받았어요.');
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('바로 올라가는 경우에는 그렇다고 미리 알린다', async () => {
    render(
      <SubmitFlow
        categories={INITIAL_CATEGORIES}
        definitions={INITIAL_ATTRIBUTES}
        onSubmit={async () => ({ ok: true as const, approved: true })}
        onCancel={vi.fn()}
        storage={seed({ ...NAMED, ...PLACED })}
        renderMap={() => <div>지도 자리</div>}
        publishesNow
      />,
    );
    await goToLastStep();

    /*
     * 누르기 전에 읽어야 하는 말입니다. 보내는 순간 공개되는데 그 사실이
     * 완료 화면에 가서야 드러나면, 폰을 잠깐 빌려 쓴 사람이나 시험 삼아
     * 넣어본 장소가 그대로 지도에 남습니다.
     */
    const note = screen.getByText('보내면 바로 지도에 올라가요.');
    expect(screen.queryByText('관리자 확인 후 지도에 올라가요.')).not.toBeInTheDocument();

    const send = screen.getByRole('button', { name: '보내기' });
    expect(note.compareDocumentPosition(send) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('보내기 직전에 즉시 올라가지 않는다고 알린다', async () => {
    setup(seed({ ...NAMED, ...PLACED }));

    await goToLastStep();

    const note = screen.getByText('관리자 확인 후 지도에 올라가요.');
    expect(note).toBeInTheDocument();

    // 누르기 전에 읽어야 하는 말이므로 버튼보다 앞에 있어야 합니다.
    const send = screen.getByRole('button', { name: '보내기' });
    expect(note.compareDocumentPosition(send) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('보내는 동안 다시 누르지 못하게 한다', async () => {
    let release = () => {};
    const slow = (): Promise<SubmitResult> =>
      new Promise((resolve) => {
        release = () => resolve({ ok: true });
      });
    const { onSubmit } = setup(seed({ ...NAMED, ...PLACED }), slow);
    await goToLastStep();

    await next();

    // 아무 반응이 없는 버튼은 반드시 다시 눌립니다. 그러면 같은 장소가
    // 승인 대기 줄에 두 번 쌓이는데, 근처 중복 안내로도 못 막습니다.
    const button = screen.getByRole('button', { name: '보내는 중…' });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute('aria-busy', 'true');
    await userEvent.click(button);
    expect(onSubmit).toHaveBeenCalledTimes(1);

    release();
  });

  it('보내고 나면 무엇이 접수됐는지 알려준다', async () => {
    setup(seed({ ...NAMED, ...PLACED }));
    await goToLastStep();

    await next();

    // 성공과 실패가 화면에서 똑같으면(둘 다 폼이 닫힘) 못 보낸 사람이
    // 등록됐다고 믿고 돌아갑니다.
    expect(await screen.findByText('고마워요. 잘 받았어요.')).toBeInTheDocument();
    expect(screen.getByText('Young V&A')).toBeInTheDocument();
    expect(screen.getByText(/보통 하루 안에요/)).toBeInTheDocument();
  });

  it('보낸 뒤 지도로 나가지 않고 다음 장소를 이어서 적는다', async () => {
    const { onCancel } = setup(seed({ ...NAMED, ...PLACED }));
    await goToLastStep();
    await next();
    expect(await screen.findByText('고마워요. 잘 받았어요.')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: '장소 더 추가하기' }));

    // 아는 곳을 여러 개 이어서 넣는 사람이 있습니다. 지도로 나갔다가 등록
    // 버튼을 다시 찾게 하면 한 장소당 두 번의 헛걸음입니다.
    expect(onCancel).not.toHaveBeenCalled();
    expect(screen.getByText('3단계 중 1')).toBeInTheDocument();
    // 화면을 안 보는 사람에게도 새 폼이 열린 것이 읽혀야 합니다. 단계가
    // 이미 'basics'라 단계 변화만 보고 있으면 여기서 아무 일도 안 납니다.
    expect(screen.getByRole('heading', { name: '어떤 곳이에요?' })).toHaveFocus();
  });

  it('이어서 적을 때 앞 장소의 값이 남아 있지 않다', async () => {
    const storage = seed({ ...NAMED, ...PLACED });
    const { onSubmit } = setup(storage);
    await goToLastStep();
    await next();

    await userEvent.click(await screen.findByRole('button', { name: '장소 더 추가하기' }));

    // 앞 장소의 값이 남아 있으면 안 고치고 지나갑니다. 그렇게 들어온 장소는
    // 틀렸다는 티도 안 나서, 승인하는 쪽에서도 걸러지지 않습니다.
    expect(screen.getByLabelText('장소 이름')).toHaveValue('');
    expect(screen.getByLabelText('왜 좋았나요')).toHaveValue('');
    // 보관해둔 초안도 함께 비워야 합니다. 이대로 탭을 닫았다가 다시 열면
    // 방금 보낸 장소가 되살아납니다.
    expect(readDraft(storage).name).toBe('');

    // 빈 폼이라 그냥 넘어가지지 않습니다 -- 두 번째가 첫 번째를 그대로
    // 복사해 보내는 일이 없어야 합니다.
    await next();
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it('바로 올라갔으면 지도에 있다고 말한다', async () => {
    const approved = async (): Promise<SubmitResult> => ({ ok: true, approved: true });
    setup(seed({ ...NAMED, ...PLACED }), approved);
    await goToLastStep();

    await next();

    // "확인하고 올릴게요"를 그대로 두면 이미 지도에 있는데도 승인 화면을
    // 또 열어보게 됩니다.
    expect(await screen.findByText(/지금 가면 보여요/)).toBeInTheDocument();
    expect(screen.queryByText(/보통 하루 안에요/)).not.toBeInTheDocument();
  });

  it('승인 여부는 서버가 답한 것만 믿는다', async () => {
    // 관리자 경로로 보냈어도 토큰이 만료돼 평소 경로로 되돌아간 경우입니다.
    const fellBack = async (): Promise<SubmitResult> => ({ ok: true });
    setup(seed({ ...NAMED, ...PLACED }), fellBack);
    await goToLastStep();

    await next();

    // 화면이 짐작하면 "지도에 올렸어요"를 보고도 지도에 없는 상태가 생깁니다.
    expect(await screen.findByText(/보통 하루 안에요/)).toBeInTheDocument();
    expect(screen.queryByText(/지금 가면 보여요/)).not.toBeInTheDocument();
  });

  it('실패하면 적은 것을 지우지 않고 그대로 둔다', async () => {
    const storage = seed({ ...NAMED, ...PLACED });
    const failing = async (): Promise<SubmitResult> => ({ ok: false, message: '연결이 끊겼어요.' });
    setup(storage, failing);
    await goToLastStep();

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
    setup(seed({ ...NAMED, ...PLACED }), flaky);
    await goToLastStep();
    await next();

    succeed = true;
    await userEvent.click(screen.getByRole('button', { name: '다시 보내기' }));

    expect(await screen.findByText('고마워요. 잘 받았어요.')).toBeInTheDocument();
  });

  it('짧은 추천 이유는 첫 단계에서 걸린다', async () => {
    // 열 자 미만이라 통과하지 못합니다.
    const { onSubmit } = setup(seed({ ...NAMED, ...PLACED, summary: '좋아요' }));

    await next();

    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByText(/조금만 더 적어주세요/)).toBeInTheDocument();
  });
});

describe('주소와 핀이 어긋난 채로 못 넘어간다', () => {
  /** 핀을 옮기는 버튼이 달린 지도. 기본 스텁은 좌표를 올릴 방법이 없습니다. */
  const withMovablePin = (storage: Storage) =>
    render(
      <SubmitFlow
        categories={INITIAL_CATEGORIES}
        definitions={INITIAL_ATTRIBUTES}
        onSubmit={succeeds}
        onCancel={vi.fn()}
        storage={storage}
        renderMap={({ onChange }) => (
          <button type="button" onClick={() => onChange({ lat: 51.5074, lng: -0.1278 })}>
            핀 옮기기
          </button>
        )}
      />,
    );

  const editAddress = async () => {
    const field = screen.getByLabelText('주소 또는 우편번호');
    await userEvent.clear(field);
    await userEvent.type(field, 'EC4Y 9BT');
  };

  it('핀을 놓은 뒤 주소를 고치면 막는다', async () => {
    /*
     * 실제로 있었던 일입니다. 주소는 Middle Temple Ln인데 핀은 Hyde Park
     * Corner에 있는 채로 다음 단계로 넘어갔습니다. 그대로 등록됐다면
     * 길찾기가 엉뚱한 곳을 열었을 것입니다.
     */
    withMovablePin(seed({ ...NAMED, ...PLACED }));

    await editAddress();
    await next();

    expect(screen.getByRole('alert')).toHaveTextContent('주소와 지도 상 핀 위치가 일치하는지');
    // 아직 첫 단계입니다. 넘어가지 못했습니다.
    expect(screen.getByRole('heading', { name: '어떤 곳이에요?' })).toBeInTheDocument();
  });

  it('핀을 다시 맞추면 그 자리에서 안내가 사라지고 넘어간다', async () => {
    // 고쳤는데 남은 경고는 다음 경고를 못 믿게 만듭니다.
    withMovablePin(seed({ ...NAMED, ...PLACED }));

    await editAddress();
    await next();
    await userEvent.click(screen.getByRole('button', { name: '핀 옮기기' }));

    expect(screen.queryByRole('alert')).toBeNull();

    await next();
    expect(screen.queryByRole('heading', { name: '어떤 곳이에요?' })).toBeNull();
  });

  it('찾기가 주소와 핀을 함께 채운 초안은 막지 않는다', async () => {
    // 검색은 둘을 한 번에 씁니다. 서로 어긋날 수가 없습니다.
    withMovablePin(seed({ ...NAMED, ...PLACED, addressFromSearch: true, pinSetAfterAddress: true }));

    await next();

    expect(screen.queryByRole('heading', { name: '어떤 곳이에요?' })).toBeNull();
  });

  it('표시가 없는 옛 초안은 막지 않는다', async () => {
    /*
     * 이 장치가 생기기 전에 저장된 초안입니다. 없는 표시를 어긋남으로 읽으면
     * 어제 적다 만 사람이 오늘 이유 없이 막힙니다.
     */
    withMovablePin(seed({ ...NAMED, ...PLACED }));

    await next();

    expect(screen.queryByRole('heading', { name: '어떤 곳이에요?' })).toBeNull();
  });
});

describe('보내기가 조용히 죽지 않는다', () => {
  /*
   * 스킴만 빠진 주소는 이제 통과합니다(withScheme). 여기서 쓸 것은 채워도
   * 안 되는 것이라야 해서, 눌리면 코드가 도는 쪽을 씁니다.
   */
  const BAD_LINK = 'javascript:alert(1)';

  it('모양이 틀린 링크는 그 칸이 보이는 단계에서 막는다', async () => {
    setup(seed({ ...NAMED, ...PLACED, link: BAD_LINK }));

    await next();

    expect(screen.getByText(/https:\/\/ 로 시작하는 주소/)).toBeInTheDocument();
    // 넘어가지 못했습니다. 링크 칸이 보이는 단계에 그대로 있습니다.
    expect(screen.getByRole('heading', { name: '어떤 곳이에요?' })).toBeInTheDocument();
  });
});

describe('SubmitFlow 분류를 바꿨을 때', () => {
  /** 카페로 「유모차 반입」을 답해둔 초안. 카페에만 있는 속성입니다. */
  const answeredAsCafe = () =>
    seed({
      ...PLACED,
      name: 'Scenery Cafe',
      categorySlug: 'cafe',
      summary: '테이블 사이가 넓어서 유모차를 옆에 세워둘 수 있어요.',
      attributes: { strollerIndoor: 'welcome', changingTable: true },
      pinSetAfterAddress: true,
      addressFromSearch: true,
    });

  it('앞 분류에서만 묻던 답을 버린다', async () => {
    const storage = answeredAsCafe();
    setup(storage);

    await userEvent.click(screen.getByRole('radio', { name: /공원/ }));

    // 공원 폼에는 유모차 반입 칸이 없습니다. 남겨두면 어디에도 안 보이는
    // 값이 검증에만 걸려서, 고칠 칸이 없는 채로 보내기가 막힙니다.
    expect(readDraft(storage).attributes).toEqual({ changingTable: true });
  });

  it('버리고 나면 보낼 수 있다', async () => {
    const { onSubmit } = setup(answeredAsCafe());

    await userEvent.click(screen.getByRole('radio', { name: /공원/ }));
    await goToLastStep();
    await next();

    // 이 자리에서 「유모차 반입은(는) 이 카테고리에 쓸 수 없습니다」로
    // 막혔습니다. 그 칸은 어느 단계에도 없어서 빠져나올 수 없었습니다.
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0][0].attributes).toEqual({ changingTable: true });
  });

  it('공통 속성의 답은 분류를 바꿔도 남는다', async () => {
    const storage = answeredAsCafe();
    setup(storage);

    // 기저귀 갈이대는 어느 분류에서나 묻습니다. 버릴 이유가 없습니다.
    for (const label of [/도서관/, /실내놀이터/, /레스토랑/]) {
      await userEvent.click(screen.getByRole('radio', { name: label }));
      expect(readDraft(storage).attributes.changingTable).toBe(true);
    }
  });

  it('되살린 초안에 정의가 없어진 키가 있어도 막히지 않는다', async () => {
    /*
     * 두 번째 문입니다. 속성 이름을 바꾸거나 지우고 배포하면, 어제 적다
     * 만 사람의 초안에 그 키가 그대로 남아 있습니다. 그 사람은 분류를
     * 안 바꿔도 같은 막다른 길에 들어섭니다 -- 위쪽 갈래(분류 바꾸기)를
     * 지나지 않으니까요.
     */
    const storage = seed({
      ...PLACED,
      ...NAMED,
      pinSetAfterAddress: true,
      addressFromSearch: true,
      attributes: { 사라진속성: true, changingTable: false },
    });
    const { onSubmit } = setup(storage);

    await goToLastStep();
    await next();

    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0][0].attributes).toEqual({ changingTable: false });
  });
});

describe('SubmitFlow 속성이 막을 때', () => {
  /** 뮤지엄으로 마지막 단계 직전까지 채워둔 초안. 머무는 시간은 5~600분입니다. */
  const museum = (attributes: Record<string, unknown> = {}) =>
    seed({ ...PLACED, ...NAMED, pinSetAfterAddress: true, addressFromSearch: true, attributes });

  const stayField = () => screen.getByLabelText('머무는 시간');

  const openAttributes = async () => {
    await next();
    await userEvent.click(screen.getByRole('button', { name: /더 자세히 알려주기/ }));
  };

  it('적는 동안에는 아무 말도 안 한다', async () => {
    setup(museum());
    await openAttributes();

    // 60을 적으려면 6을 지나야 합니다. 여기서 붉은 줄이 서면 고치는 일을
    // 방해합니다. 폼의 다른 칸들은 전부 「다음」을 누른 뒤에만 말합니다.
    await userEvent.type(stayField(), '3');

    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(stayField()).not.toHaveAttribute('aria-invalid');
  });

  it('다음을 누르면 그 단계에서 막고 왜인지 칸 옆에 붙인다', async () => {
    setup(museum());
    await openAttributes();
    await userEvent.type(stayField(), '3');
    await next();

    // 확인 화면으로 넘어가면 안 됩니다. 그 칸이 거기 없습니다.
    expect(screen.getByRole('heading', { name: '부모가 궁금해할 것' })).toBeInTheDocument();
    expect(screen.getByText('5분에서 600분 사이로 적어주세요.')).toBeInTheDocument();
    expect(stayField()).toHaveAttribute('aria-invalid', 'true');
  });

  it('버튼 위에는 어느 칸인지만 남긴다', async () => {
    setup(museum());
    await openAttributes();
    await userEvent.type(stayField(), '3');
    await next();

    // 왜인지는 칸 옆에 이미 있습니다. 같은 문장을 두 곳에 두면 한 번
    // 읽고 나머지는 눈이 건너뜁니다.
    const blocker = screen.getByRole('alert');
    expect(blocker).toHaveTextContent('머무는 시간을 고쳐야 넘어갈 수 있어요.');
    expect(blocker).not.toHaveTextContent('600분');
  });

  it('고치면 그 자리에서 풀린다', async () => {
    const { onSubmit } = setup(museum());
    await openAttributes();
    await userEvent.type(stayField(), '3');
    await next();

    // 비우면 「모름」입니다. 억지로 숫자를 만들어 넣지 않아도 됩니다.
    await userEvent.clear(stayField());

    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    await next();
    await next();
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
  });

  it('접힌 자리에 있어도 펴서 보여준다', async () => {
    // 「머무는 시간」은 뮤지엄에서 보조 속성이라 접혀 있습니다. 저장된
    // 초안에 범위 밖 값이 들어 있으면 펴본 적도 없이 막힙니다.
    setup(museum({ durationMinutes: 3 }));
    await next();
    await next();

    expect(screen.getByText('5분에서 600분 사이로 적어주세요.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '접기' })).toBeDisabled();
  });

  it('확인 화면까지 샜다면 그 칸이 있는 단계로 데려간다', async () => {
    /*
     * 앞의 관문이 있으면 폼을 거쳐서는 이 길로 올 수 없습니다. 그래도
     * 남깁니다 -- 검사하는 칸과 막는 칸의 목록이 갈라지는 일은 반드시
     * 다시 일어납니다.
     *
     * 갈라지는 실제 모양을 그대로 재현합니다. 범위가 없던 속성에 값을
     * 적어 확인 화면까지 간 사람이 있는데, 그 사이에 범위를 좁힌 정의가
     * 배포됩니다. 그 사람의 화면은 이미 확인 단계에 있습니다.
     */
    const loose = INITIAL_ATTRIBUTES.map((definition) =>
      definition.key === 'durationMinutes' ? { ...definition, numberFormat: undefined } : definition,
    );
    const onSubmit = vi.fn(succeeds);
    const props = (definitions: typeof INITIAL_ATTRIBUTES) => (
      <SubmitFlow
        categories={INITIAL_CATEGORIES}
        definitions={definitions}
        onSubmit={onSubmit}
        onCancel={vi.fn()}
        storage={museum({ durationMinutes: 3 })}
        renderMap={() => <div>지도 자리</div>}
      />
    );

    const view = render(props(loose));
    await next();
    await next();
    expect(screen.getByRole('heading', { name: '이대로 보낼까요?' })).toBeInTheDocument();

    // 범위를 좁힌 정의가 배포됐습니다.
    view.rerender(props(INITIAL_ATTRIBUTES));
    await next();

    // 보내기가 막히는 것만으로는 부족합니다. 그 칸이 이 화면에 없습니다.
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByRole('heading', { name: '부모가 궁금해할 것' })).toBeInTheDocument();
    expect(screen.getByText('5분에서 600분 사이로 적어주세요.')).toBeInTheDocument();
  });
});
