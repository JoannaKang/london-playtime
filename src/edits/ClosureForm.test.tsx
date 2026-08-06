import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CURRENT_PLACE_SCHEMA_VERSION, type Place } from '../shared/place';
import type { PlaceEditDraft } from '../shared/placeEdit';
import type { SubmitResult } from '../shared/postJson';
import { ClosureForm } from './ClosureForm';

const place: Place = {
  id: 'scenery',
  schemaVersion: CURRENT_PLACE_SCHEMA_VERSION,
  name: 'Scenery',
  address: '171 Union St, London SE1 0LN, UK',
  location: { lat: 51.50366, lng: -0.0993 },
  categorySlug: 'cafe',
  summary: '테이블 간격이 넓어서 유모차 진입이 쉬워요.',
  attributes: { highChair: true },
  tags: [],
  photos: [],
  status: 'approved',
  createdAt: '2026-08-04T07:00:00.000Z',
  updatedAt: '2026-08-04T07:00:00.000Z',
};

const setup = (result: SubmitResult = { ok: true }) => {
  const onSubmit = vi.fn(async (_draft: PlaceEditDraft) => result);
  const onDone = vi.fn();
  const onCancel = vi.fn();

  render(
    <ClosureForm place={place} onSubmit={onSubmit} onCancel={onCancel} onDone={onDone} />,
  );

  return { onSubmit, onDone, onCancel };
};

const REASON = '지난주에 갔더니 임대 안내문이 붙어 있었어요.';

describe('ClosureForm', () => {
  it('무슨 일이 일어나는지 먼저 말한다', () => {
    setup();

    /*
     * 적고 나서 보내기 버튼 위에서 처음 알게 되면 이미 마음을 정한
     * 뒤입니다. 되돌리기 어려운 판정일수록 그 사실이 앞에 와야 합니다.
     */
    expect(screen.getByText(/지도에서 사라져요/)).toBeInTheDocument();
  });

  it('근거를 적어야 보낼 수 있다', async () => {
    const { onSubmit } = setup();

    // 승인하면 지도에서 사라집니다. 관리자가 근거 없이 받으면 안 됩니다.
    expect(screen.getByRole('button', { name: '보내기' })).toBeDisabled();

    await userEvent.type(screen.getByRole('textbox'), REASON);
    await userEvent.click(screen.getByRole('button', { name: '보내기' }));

    expect(onSubmit).toHaveBeenCalledWith({
      placeId: 'scenery',
      categorySlug: 'cafe',
      changes: {},
      closed: true,
      note: REASON,
    });
  });

  it('너무 짧으면 보내지 않고 그렇게 말한다', async () => {
    const { onSubmit } = setup();

    await userEvent.type(screen.getByRole('textbox'), '닫음');
    await userEvent.click(screen.getByRole('button', { name: '보내기' }));

    expect(onSubmit).not.toHaveBeenCalled();
    expect(await screen.findByRole('alert')).toHaveTextContent(/한 줄 적어주세요/);
  });

  it('고쳐 쓰기 시작하면 오류를 지운다', async () => {
    setup();

    await userEvent.type(screen.getByRole('textbox'), '닫음');
    await userEvent.click(screen.getByRole('button', { name: '보내기' }));
    await screen.findByRole('alert');

    await userEvent.type(screen.getByRole('textbox'), '이라고 붙어 있었어요.');

    // 고쳐 쓰는 동안 붉은 글씨가 남아 있으면 아직 틀린 줄 압니다.
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('링크는 넣을 수 없다', async () => {
    const { onSubmit } = setup();

    await userEvent.type(screen.getByRole('textbox'), '자세한 건 http://spam.example 참고하세요');
    await userEvent.click(screen.getByRole('button', { name: '보내기' }));

    expect(onSubmit).not.toHaveBeenCalled();
    expect(await screen.findByRole('alert')).toHaveTextContent(/링크는 넣을 수 없어요/);
  });

  it('속성은 하나도 건드리지 않는다', async () => {
    const { onSubmit } = setup();

    await userEvent.type(screen.getByRole('textbox'), REASON);
    await userEvent.click(screen.getByRole('button', { name: '보내기' }));

    // 문 닫은 곳의 하이체어를 고칠 이유가 없습니다. 내려달라는 말만 합니다.
    expect(onSubmit.mock.calls[0][0].changes).toEqual({});
    expect(onSubmit.mock.calls[0][0]).not.toHaveProperty('newCategorySlug');
  });

  it('보내고 나면 부르는 쪽에 알린다', async () => {
    const { onDone } = setup();

    await userEvent.type(screen.getByRole('textbox'), REASON);
    await userEvent.click(screen.getByRole('button', { name: '보내기' }));

    expect(onDone).toHaveBeenCalled();
  });

  it('실패하면 적은 내용을 지우지 않는다', async () => {
    const { onDone } = setup({ ok: false, message: '보내지 못했어요.' });

    await userEvent.type(screen.getByRole('textbox'), REASON);
    await userEvent.click(screen.getByRole('button', { name: '보내기' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('보내지 못했어요.');
    expect(screen.getByRole('textbox')).toHaveValue(REASON);
    // 완료로 넘어가면 아무것도 안 됐는데 신고한 줄 알고 나갑니다.
    expect(onDone).not.toHaveBeenCalled();
  });

  it('지금은 지도에 그대로라고 미리 말한다', () => {
    setup();

    // 보낸 뒤 지도에 그대로인 걸 보고 실패한 줄 알면 몇 번씩 보냅니다.
    expect(screen.getByText(/관리자가 확인한 뒤 내려요/)).toBeInTheDocument();
  });

  it('그만두면 부르는 쪽에 알린다', async () => {
    const { onCancel } = setup();

    await userEvent.click(screen.getByRole('button', { name: '그만두기' }));

    expect(onCancel).toHaveBeenCalled();
  });
});
