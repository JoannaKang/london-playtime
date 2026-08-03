import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { INITIAL_ATTRIBUTES, INITIAL_CATEGORIES } from '../shared/taxonomy';
import { SubmitFlow } from './SubmitFlow';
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

const setup = (storage: Storage = fakeStorage()) => {
  const onSubmit = vi.fn();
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

const next = () => userEvent.click(screen.getByRole('button', { name: /다음|보내기/ }));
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
    expect(screen.getByText('관리자 확인 후 지도에 올라가요.')).toBeInTheDocument();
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
