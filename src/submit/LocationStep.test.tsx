import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CURRENT_PLACE_SCHEMA_VERSION, type Coordinates, type Place } from '../shared/place';
import { LocationStep } from './LocationStep';

const YOUNG_VA: Coordinates = { lat: 51.5296, lng: -0.0553 };

const place = (name: string, location: Coordinates): Place => ({
  id: name,
  schemaVersion: CURRENT_PLACE_SCHEMA_VERSION,
  name,
  address: 'London',
  location,
  categorySlug: 'cafe',
  summary: '',
  attributes: {},
  tags: [],
  photos: [],
  status: 'approved',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
});

/** 30m 남짓. 같은 건물이나 바로 옆입니다. */
const nearbyPlace = place('Towpath Café', { lat: YOUNG_VA.lat + 0.0003, lng: YOUNG_VA.lng });
/** 1km 넘게. 다른 동네입니다. */
const farPlace = place('먼 카페', { lat: YOUNG_VA.lat + 0.02, lng: YOUNG_VA.lng });

const getCurrentPosition = vi.fn();

beforeEach(() => {
  getCurrentPosition.mockReset();
  vi.stubGlobal('navigator', { geolocation: { getCurrentPosition } });
});

afterEach(() => {
  vi.unstubAllGlobals();
  window.history.replaceState({}, '', '/');
});

/** 브라우저가 위치를 돌려준 상황을 흉내냅니다. */
const succeedWith = ({ lat, lng }: Coordinates) => {
  const onSuccess = getCurrentPosition.mock.calls[0][0];
  act(() => onSuccess({ coords: { latitude: lat, longitude: lng } }));
};

const failWith = (code: number) => {
  const onFailure = getCurrentPosition.mock.calls[0][1];
  act(() => onFailure({ code, PERMISSION_DENIED: 1 }));
};

/** 구글이 요청을 거절한 상황. detail에 거절 사유가 담겨 옵니다. */
const rejectedWith = (detail: string) =>
  vi.fn(async () => ({ ok: false as const, message: '지금은 찾을 수 없어요.', detail }));

const setup = (props: Partial<React.ComponentProps<typeof LocationStep>> = {}) => {
  const onLocation = vi.fn();
  const onAddress = vi.fn();
  render(
    <LocationStep
      location={null}
      address=""
      onLocation={onLocation}
      onAddress={onAddress}
      {...props}
    >
      <div data-testid="map">지도 자리</div>
    </LocationStep>,
  );
  return { onLocation, onAddress };
};

describe('LocationStep', () => {
  it('지도를 넘겨받은 자리에 그린다', () => {
    setup();

    expect(screen.getByTestId('map')).toBeInTheDocument();
  });

  it('현재 위치를 찾으면 좌표를 올린다', async () => {
    const { onLocation } = setup();

    await userEvent.click(screen.getByRole('button', { name: '현재 위치로 놓기' }));
    succeedWith(YOUNG_VA);

    expect(onLocation).toHaveBeenCalledWith(YOUNG_VA);
  });

  it('찾은 위치를 그대로 확정하지 않고 맞춰보라고 한다', async () => {
    setup({ location: YOUNG_VA });

    // 런던 도심 GPS는 건물 때문에 수십 미터씩 틀어집니다. 그대로 저장하면
    // 옆 블록에 핀이 찍히고, 그걸 보고 찾아간 사람은 헤맵니다.
    expect(screen.getByText(/지도를 움직여 맞춰주세요/)).toBeInTheDocument();
  });

  it('카테고리가 알려준 자리를 그대로 전한다', () => {
    setup({
      location: YOUNG_VA,
      pinHint: '공원이 넓으면 정문 말고 놀이터 자리에 맞춰주세요.',
    });

    // "정확한 자리"의 뜻이 카테고리마다 다릅니다. 넓은 공원의 정문에 핀이
    // 찍히면 유모차를 밀고 한참을 더 걸어야 합니다.
    expect(screen.getByText(/놀이터 자리에 맞춰주세요/)).toBeInTheDocument();
  });

  it('카테고리에 문구가 없어도 맞춰보라고는 한다', () => {
    setup({ location: YOUNG_VA });

    // 카테고리는 운영 중에 늘어나므로 문구가 없는 분류가 반드시 생깁니다.
    // 그때 안내가 통째로 사라지면 아무도 핀을 안 맞춥니다.
    expect(screen.getByText(/핀이 그 자리에 있나요/)).toBeInTheDocument();
  });

  it('아직 정하지 않았으면 두 가지 방법을 다 알려준다', () => {
    setup();

    // 그 자리에 있는 사람과 집에서 떠올리는 사람이 둘 다 씁니다.
    expect(screen.getByText(/지도를 움직여 핀을 그 자리에 맞춰주세요/)).toBeInTheDocument();
    expect(screen.getByText(/지금 그곳에 계시면 위 버튼이 빠릅니다/)).toBeInTheDocument();
  });

  it('주소와 버튼이 지도보다 위에 있다', () => {
    setup({ placeName: 'Mini Mozart', findPlace: vi.fn() });

    /*
     * 예전에는 지도가 맨 위였고 주소 칸이 맨 아래였습니다. 그래서 402px
     * 화면에서 주소를 적으려면 지도를 지나 한참 내려가야 했고, 정작
     * 그 주소로 찾을 방법은 없었습니다.
     *
     * 이제 이름 바로 아래에서 주소를 적고 그 자리에서 찾습니다. 지도는
     * 결과를 확인하는 자리라 그 뒤입니다.
     */
    const address = screen.getByLabelText('주소 또는 우편번호');
    const find = screen.getByRole('button', { name: '이 정보로 찾기' });
    const map = screen.getByTestId('map');

    expect(address.compareDocumentPosition(find) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(find.compareDocumentPosition(map) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('핀 안내는 지도 아래에 있다', () => {
    setup();

    // 카테고리 칩 곁에 있어야 칩을 누르는 순간 문구가 바뀌는 것이 보입니다.
    const map = screen.getByTestId('map');
    const guide = screen.getByText(/지도를 움직여 핀을 그 자리에 맞춰주세요/);

    expect(map.compareDocumentPosition(guide) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('찾는 동안 다시 누르지 못하게 한다', async () => {
    setup();

    await userEvent.click(screen.getByRole('button', { name: '현재 위치로 놓기' }));

    expect(screen.getByRole('button', { name: '위치를 찾는 중…' })).toBeDisabled();
  });

  it('권한이 거부돼도 다른 길을 함께 알려준다', async () => {
    setup();

    await userEvent.click(screen.getByRole('button', { name: '현재 위치로 놓기' }));
    failWith(1);

    // 여기서 막다른 길이 되면 제출 자체가 끝납니다.
    expect(screen.getByRole('status')).toHaveTextContent('지도를 직접 움직여');
  });

  it('지도를 못 불러와도 주소로 보낼 수 있게 한다', () => {
    const onLocation = vi.fn();
    render(
      <LocationStep location={null} address="" onLocation={onLocation} onAddress={vi.fn()} />,
    );

    // 지도가 없다고 제출을 통째로 막으면 이 사람은 다시 오지 않습니다.
    expect(screen.getByText(/지도를 불러오지 못했어요/)).toBeInTheDocument();
    expect(screen.getByLabelText('주소 또는 우편번호')).toBeInTheDocument();
  });

  it('우편번호만 적어도 된다고 알려준다', () => {
    setup();

    // 런던 부모는 전체 주소는 몰라도 우편번호는 압니다. 일곱 글자면
    // 한 손으로 칠 수 있습니다.
    expect(screen.getByLabelText('주소 또는 우편번호')).toHaveAccessibleDescription(
      /우편번호만 적어도 돼요/,
    );
  });

  it('적은 주소를 위로 올린다', async () => {
    const { onAddress } = setup();

    await userEvent.type(screen.getByLabelText('주소 또는 우편번호'), 'E');

    expect(onAddress).toHaveBeenCalledWith('E');
  });

  it('주소가 좌표를 대신하지는 않는다', async () => {
    const { onLocation } = setup();

    await userEvent.type(screen.getByLabelText('주소 또는 우편번호'), 'E8 4QJ');

    // 주소를 좌표로 바꾸면 오타가 조용히 엉뚱한 좌표가 됩니다.
    // 좌표는 사람이 눈으로 본 지도에서만 나옵니다.
    expect(onLocation).not.toHaveBeenCalled();
  });

  it('이름을 적었으면 그 이름으로 찾을 수 있다', async () => {
    const findPlace = vi.fn(async () => ({
      ok: true as const,
      place: { name: 'Young V&A', address: 'E2 9PA', location: YOUNG_VA },
    }));
    const { onLocation, onAddress } = setup({ placeName: 'Young V&A', findPlace });

    await userEvent.click(screen.getByRole('button', { name: '이 정보로 찾기' }));

    // 지금 있는 곳과 등록하려는 곳이 멀면 지도를 밀어 찾기가 사실상 불가능합니다.
    expect(findPlace).toHaveBeenCalledWith('Young V&A');
    expect(onLocation).toHaveBeenCalledWith(YOUNG_VA);
    expect(onAddress).toHaveBeenCalledWith('E2 9PA');
  });

  it('이름과 주소를 합쳐서 찾는다', async () => {
    const findPlace = vi.fn(async () => ({
      ok: true as const,
      place: { name: 'Battersea Arts Centre', address: 'Lavender Hill', location: { lat: 51.4, lng: -0.16 } },
    }));
    setup({ placeName: 'Mini Mozart', address: 'SW11 5TN', findPlace });

    await userEvent.click(screen.getByRole('button', { name: '이 정보로 찾기' }));

    // 구글이 모르는 브랜드는 무시하고 우편번호로 내려앉습니다. 그게 목적입니다.
    expect(findPlace).toHaveBeenCalledWith('Mini Mozart SW11 5TN');
  });

  it('주소만 적어도 찾을 수 있다', async () => {
    const findPlace = vi.fn(async () => ({
      ok: true as const,
      place: { name: '', address: 'SW11 5TN', location: { lat: 51.4, lng: -0.16 } },
    }));
    setup({ placeName: '', address: 'SW11 5TN', findPlace });

    // 집에서 릴스를 보고 등록하는 사람은 우편번호만 압니다. 이름으로만
    // 찾을 수 있으면 그 사람은 여기서 막힙니다.
    expect(screen.getByRole('button', { name: '이 정보로 찾기' })).toBeEnabled();
    await userEvent.click(screen.getByRole('button', { name: '이 정보로 찾기' }));
    expect(findPlace).toHaveBeenCalledWith('SW11 5TN');
  });

  it('둘 다 비었으면 찾기를 누를 수 없다', () => {
    setup({ placeName: '  ', address: '  ', findPlace: vi.fn() });

    // 부르면 그대로 요금이 나갑니다. 결과가 뻔한 요청은 보내지 않습니다.
    expect(screen.getByRole('button', { name: '이 정보로 찾기' })).toBeDisabled();
  });

  it('구글이 무엇을 찾았는지 보여준다', async () => {
    const findPlace = vi.fn(async () => ({
      ok: true as const,
      place: {
        name: 'Battersea Arts Centre',
        address: 'Lavender Hill, London SW11 5TN',
        location: { lat: 51.46, lng: -0.15 },
      },
    }));
    setup({ placeName: 'Mini Mozart', address: 'SW11 5TN', findPlace });

    await userEvent.click(screen.getByRole('button', { name: '이 정보로 찾기' }));

    // 주소 검색은 친 것이 그대로 돌아와서 아무것도 확인해주지 않습니다.
    // 건물 이름이 두 번째 신호입니다.
    expect(await screen.findByText(/Battersea Arts Centre/)).toBeInTheDocument();
  });

  it('이름 없이 주소만 돌아오면 대략의 자리라고 말한다', async () => {
    const findPlace = vi.fn(async () => ({
      ok: true as const,
      place: { name: '', address: 'SW11 5TN, UK', location: { lat: 51.46, lng: -0.15 } },
    }));
    setup({ placeName: '', address: 'SW11 5TN', findPlace });

    await userEvent.click(screen.getByRole('button', { name: '이 정보로 찾기' }));

    // 우편번호 자리는 건물 입구가 아니라 도로 한 구간입니다.
    expect(await screen.findByText(/대략의 자리예요/)).toBeInTheDocument();
  });

  it('칸을 고치면 지난 결과를 지운다', async () => {
    const findPlace = vi.fn(async () => ({
      ok: true as const,
      place: { name: 'Battersea Arts Centre', address: 'SW11 5TN', location: { lat: 51.46, lng: -0.15 } },
    }));
    const view = render(
      <LocationStep
        location={null}
        address="SW11 5TN"
        onLocation={vi.fn()}
        onAddress={vi.fn()}
        placeName="Mini Mozart"
        findPlace={findPlace}
      />,
    );
    await userEvent.click(screen.getByRole('button', { name: '이 정보로 찾기' }));
    await screen.findByText(/Battersea Arts Centre/);

    view.rerender(
      <LocationStep
        location={null}
        address="E8 4QJ"
        onLocation={vi.fn()}
        onAddress={vi.fn()}
        placeName="Mini Mozart"
        findPlace={findPlace}
      />,
    );

    // 남겨두면 오래된 결과가 다음 검색을 확인해주는 것처럼 보입니다.
    expect(screen.queryByText(/Battersea Arts Centre/)).not.toBeInTheDocument();
  });

  it('못 찾으면 지난 결과를 남기지 않는다', async () => {
    const findPlace = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        place: { name: 'Battersea Arts Centre', address: 'SW11 5TN', location: { lat: 51.46, lng: -0.15 } },
      })
      .mockResolvedValue({ ok: false, message: '못 찾았어요.' });
    setup({ placeName: 'Mini Mozart', address: 'SW11 5TN', findPlace });

    await userEvent.click(screen.getByRole('button', { name: '이 정보로 찾기' }));
    await screen.findByText(/Battersea Arts Centre/);
    await userEvent.click(screen.getByRole('button', { name: '이 정보로 찾기' }));

    await screen.findByText('못 찾았어요.');
    expect(screen.queryByText(/Battersea Arts Centre/)).not.toBeInTheDocument();
  });

  it('손으로 적어둔 주소를 덮지 않는다', async () => {
    const findPlace = vi.fn(async () => ({
      ok: true as const,
      place: { name: 'Young V&A', address: '구글이 아는 주소', location: YOUNG_VA },
    }));
    const { onAddress } = setup({ placeName: 'Young V&A', address: 'E2 9PA', findPlace });

    await userEvent.click(screen.getByRole('button', { name: '이 정보로 찾기' }));

    expect(onAddress).not.toHaveBeenCalled();
  });

  it('못 찾으면 직접 놓으라고 알려준다', async () => {
    const findPlace = vi.fn(async () => ({ ok: false as const, message: '못 찾았어요.' }));
    const { onLocation } = setup({ placeName: '없는 가게', findPlace });

    await userEvent.click(screen.getByRole('button', { name: '이 정보로 찾기' }));

    // 편의 기능이지 필수 경로가 아닙니다. 여기서 막히면 안 됩니다.
    expect(await screen.findByText('못 찾았어요.')).toBeInTheDocument();
    expect(onLocation).not.toHaveBeenCalled();
  });

  it('거절 사유를 평소에는 감춘다', async () => {
    setup({ placeName: 'Young V&A', findPlace: rejectedWith('429: Quota exceeded') });

    await userEvent.click(screen.getByRole('button', { name: '이 정보로 찾기' }));

    // 영문 오류 문장은 이 서비스를 쓰는 사람에게는 읽을 수 없는 글자이고,
    // 프로젝트 번호 같은 내부 값이 섞여 나옵니다.
    expect(await screen.findByText('지금은 찾을 수 없어요.')).toBeInTheDocument();
    expect(screen.queryByText(/Quota exceeded/)).not.toBeInTheDocument();
  });

  it('주소에 debug를 붙이면 거절 사유를 보여준다', async () => {
    window.history.replaceState({}, '', '/?debug');
    setup({ placeName: 'Young V&A', findPlace: rejectedWith('429: Quota exceeded') });

    await userEvent.click(screen.getByRole('button', { name: '이 정보로 찾기' }));

    // 폰에는 개발자 콘솔이 없습니다. 화면이 유일한 창구라서 감추기만 하면
    // 다음 문제에서 또 이유를 못 봅니다.
    expect(await screen.findByText(/Quota exceeded/)).toBeInTheDocument();
  });

  it('찾는 함수가 없으면 버튼을 그리지 않는다', () => {
    setup({ placeName: 'Young V&A' });

    expect(screen.queryByRole('button', { name: '이 정보로 찾기' })).not.toBeInTheDocument();
  });

  it('근처에 이미 있는 장소를 알려준다', () => {
    setup({ location: YOUNG_VA, places: [nearbyPlace, farPlace] });

    // 익명 제출에서 가장 흔한 나쁜 제출은 악의가 아니라 중복입니다.
    expect(screen.getByText('이 근처에 이미 있어요')).toBeInTheDocument();
    expect(screen.getByText('Towpath Café')).toBeInTheDocument();
    expect(screen.queryByText('먼 카페')).not.toBeInTheDocument();
  });

  it('얼마나 가까운지 함께 보여준다', () => {
    setup({ location: YOUNG_VA, places: [nearbyPlace] });

    // 이름만으로는 자기가 앉아 있는 카페와 같은 곳인지 알 수 없습니다.
    expect(screen.getByText(/^\d+m$/)).toBeInTheDocument();
  });

  it('근처 안내를 누를 수 있는 것처럼 그리지 않는다', () => {
    setup({ location: YOUNG_VA, places: [nearbyPlace] });

    // 흰 알약에 그림자까지 있으면 이 화면의 규칙상 "고른 답"으로 읽히는데,
    // 눌러도 아무 일이 없으면 앱이 고장 난 것으로 보입니다.
    expect(screen.queryByRole('button', { name: 'Towpath Café' })).not.toBeInTheDocument();
  });

  it('중복이어도 막지 않고 이어갈 수 있다고 말한다', () => {
    setup({ location: YOUNG_VA, places: [nearbyPlace] });

    // 한 건물에 카페와 베이비 클래스가 같이 있을 수 있고 옆 가게는 다른
    // 장소입니다. 판단은 제출하는 사람이 합니다.
    expect(screen.getByText(/다른 곳이면 그대로 이어가세요/)).toBeInTheDocument();
  });

  it('아직 위치를 안 정했으면 근처 안내를 그리지 않는다', () => {
    setup({ places: [nearbyPlace] });

    expect(screen.queryByText('이 근처에 이미 있어요')).not.toBeInTheDocument();
  });

  it('오류를 해당 칸에 붙여 읽어준다', () => {
    setup({ errors: { address: '주소나 우편번호를 적어주세요.' } });

    const input = screen.getByLabelText('주소 또는 우편번호');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAccessibleDescription(/주소나 우편번호를 적어주세요/);
  });
});
