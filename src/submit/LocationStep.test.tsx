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

/** 부모가 주소를 도로 내려보내는 상황까지 흉내냅니다. */
const renderStep = (props: Partial<React.ComponentProps<typeof LocationStep>> = {}) => {
  const view = render(
    <LocationStep location={null} address="" onLocation={vi.fn()} onAddress={vi.fn()} {...props}>
      <div data-testid="map">지도 자리</div>
    </LocationStep>,
  );
  return {
    rerender: (address: string) =>
      view.rerender(
        <LocationStep
          location={null}
          onLocation={vi.fn()}
          onAddress={vi.fn()}
          {...props}
          address={address}
        >
          <div data-testid="map">지도 자리</div>
        </LocationStep>,
      ),
  };
};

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

    await userEvent.click(screen.getByRole('button', { name: '지금 내 위치로 맞출게요' }));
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
    expect(screen.getByText(/자동으로 지정된 위치가 정확하지 않으면/)).toBeInTheDocument();
  });

  it('아직 정하지 않았으면 두 가지 방법을 다 알려준다', () => {
    setup();

    // 그 자리에 있는 사람과 집에서 떠올리는 사람이 둘 다 씁니다.
    expect(screen.getByText(/지도를 움직여 핀을 그 자리에 맞춰주세요/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '지금 내 위치로 맞출게요' })).toBeInTheDocument();
  });

  it('내 위치 버튼은 지도 아래에 있다', () => {
    setup({ placeName: 'Young V&A', findPlace: vi.fn() });

    /*
     * 전에는 찾기와 한 줄에 나란히 앉아 "둘 중 하나를 고르는 것"으로
     * 읽혔습니다. 실제로는 하나가 주된 길이고 하나는 그게 안 통할 때
     * 쓰는 보완재입니다 -- 지도를 보고 "여기가 아닌데" 했을 때 손이
     * 닿는 자리가 맞습니다.
     */
    const map = screen.getByTestId('map');
    const locate = screen.getByRole('button', { name: '지금 내 위치로 맞출게요' });

    expect(map.compareDocumentPosition(locate) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('찾기 버튼과 그 결과가 주소 칸보다 위에 있다', async () => {
    const findPlace = vi.fn(async () => ({
      ok: true as const,
      place: { name: 'Young V&A', address: 'Cambridge Heath Rd', location: YOUNG_VA },
    }));
    setup({ placeName: 'Young V&A', findPlace });

    /*
     * 결과 줄이 지도 아래에 있던 때가 있었습니다. 402px에서 재보니 그
     * 자리가 스크롤 영역 바닥 밖이라, 찾기를 눌러도 화면이 픽셀 단위로
     * 그대로였습니다. 결과를 보려면 400px을 밀어야 했고 그 사이를 지도가
     * 막고 있었습니다. 이 줄이 이 화면의 유일한 검증 장치인데요.
     *
     * 그리고 버튼이 무엇 옆에 있는지가 곧 그 버튼의 목적어입니다.
     * 주소 칸 밑에 있으면 문구를 뭘로 바꿔도 눈은 주소를 가리킵니다.
     */
    const find = screen.getByRole('button', { name: '장소 이름으로 구글에서 찾기' });
    await userEvent.click(find);

    const found = await screen.findByText(/Young V&A/);
    const address = screen.getByLabelText('주소 또는 우편번호');
    const map = screen.getByTestId('map');

    expect(find.compareDocumentPosition(found) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(found.compareDocumentPosition(address) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(address.compareDocumentPosition(map) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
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

    await userEvent.click(screen.getByRole('button', { name: '지금 내 위치로 맞출게요' }));

    expect(screen.getByRole('button', { name: '위치를 찾는 중…' })).toBeDisabled();
  });

  it('권한이 거부돼도 다른 길을 함께 알려준다', async () => {
    setup();

    await userEvent.click(screen.getByRole('button', { name: '지금 내 위치로 맞출게요' }));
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

  it('찾기가 채운 주소를 직접 고칠 수 있다고 알려준다', () => {
    setup();

    // 이 칸은 이제 대개 찾기가 채웁니다. 그래서 안내도 "무엇을 적어라"가
    // 아니라 "틀렸으면 고쳐라"입니다 -- 사람이 할 일이 그것으로 바뀌었습니다.
    expect(screen.getByLabelText('주소 또는 우편번호')).toHaveAccessibleDescription(
      /자동 입력된 주소가 틀렸다면 직접 적어주세요/,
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

    await userEvent.click(screen.getByRole('button', { name: '장소 이름으로 구글에서 찾기' }));

    // 지금 있는 곳과 등록하려는 곳이 멀면 지도를 밀어 찾기가 사실상 불가능합니다.
    expect(findPlace).toHaveBeenCalledWith('Young V&A');
    expect(onLocation).toHaveBeenCalledWith(YOUNG_VA);
    // 두 번째 인자는 "구글이 찾아 채운 값"이라는 표시입니다.
    expect(onAddress).toHaveBeenCalledWith('E2 9PA', true);
  });

  it('찾은 결과가 자기가 덮어쓴 주소 때문에 지워지지 않는다', async () => {
    /*
     * 스크린샷 픽스처가 잡아준 회귀입니다.
     *
     * 이름이나 주소가 바뀌면 지난 결과를 지우는 효과가 있는데, 검색이 주소를
     * 항상 덮게 바꾸는 순간 그 효과가 방금 나온 결과를 즉시 지웠습니다.
     * 화면에는 누르기 전과 똑같은 것이 남았습니다 -- 고치려던 증상 그대로요.
     *
     * 검색이 써넣은 값과 사람이 고친 값을 가르지 못하면 이 버그가 돌아옵니다.
     */
    const findPlace = vi.fn(async () => ({
      ok: true as const,
      place: { name: 'Young V&A', address: 'Cambridge Heath Rd', location: YOUNG_VA },
    }));
    const { rerender } = renderStep({ placeName: 'Young V&A', address: 'E8 1HP', findPlace });

    await userEvent.click(screen.getByRole('button', { name: '장소 이름으로 구글에서 찾기' }));
    // 부모가 새 주소를 도로 내려보냅니다. 실제 폼이 하는 일 그대로입니다.
    rerender('Cambridge Heath Rd');

    expect(await screen.findByText(/Cambridge Heath Rd/)).toBeInTheDocument();
  });

  it('사람이 주소를 고치면 지난 결과는 지워진다', async () => {
    const findPlace = vi.fn(async () => ({
      ok: true as const,
      place: { name: 'Young V&A', address: 'Cambridge Heath Rd', location: YOUNG_VA },
    }));
    const { rerender } = renderStep({ placeName: 'Young V&A', address: '', findPlace });

    await userEvent.click(screen.getByRole('button', { name: '장소 이름으로 구글에서 찾기' }));
    rerender('Cambridge Heath Rd');
    expect(await screen.findByText(/구글에서 찾은 곳/)).toBeInTheDocument();

    // 손으로 고친 순간, 지난 결과는 더 이상 이 주소를 확인해주지 않습니다.
    rerender('사람이 고친 주소');

    expect(screen.queryByText(/구글에서 찾은 곳/)).not.toBeInTheDocument();
  });

  it('이름이 있으면 주소는 질의에 넣지 않는다', async () => {
    const findPlace = vi.fn(async () => ({
      ok: true as const,
      place: { name: 'Battersea Arts Centre', address: 'Lavender Hill', location: { lat: 51.4, lng: -0.16 } },
    }));
    setup({ placeName: 'Mini Mozart', address: 'SW11 5TN', findPlace });

    await userEvent.click(screen.getByRole('button', { name: '장소 이름으로 구글에서 찾기' }));

    /*
     * 합쳐 보내면 결과가 한 번 나온 뒤의 「다시 찾기」가 구조적으로 같은
     * 답을 돌려줍니다 -- 구글이 준 주소가 그대로 질의에 다시 들어가니까요.
     * 이름을 고쳐도 질의 안의 낡은 주소가 이겨서, 첫 결과가 틀리면 그
     * 자리에서 빠져나올 길이 없었습니다.
     */
    expect(findPlace).toHaveBeenCalledWith('Mini Mozart');
  });

  it('찾으면 주소를 덮어쓴다', async () => {
    const findPlace = vi.fn(async () => ({
      ok: true as const,
      place: { name: 'Young V&A', address: 'Cambridge Heath Rd, London E2 9PA', location: YOUNG_VA },
    }));
    const { onAddress } = setup({ placeName: 'Young V&A', address: 'E8 1HP', findPlace });

    await userEvent.click(screen.getByRole('button', { name: '장소 이름으로 구글에서 찾기' }));

    /*
     * 전에는 "비어 있을 때만" 채웠습니다. 손으로 적은 것과 먼저 검색이
     * 채워준 것을 구별할 수 없어서 둘 다 지켰고, 그래서 이름을 고치고 다시
     * 찾으면 핀만 옮겨가고 주소는 낡은 채로 남았습니다. 그 주소로 길찾기가
     * 열려서 엉뚱한 지점이 떴습니다.
     */
    expect(onAddress).toHaveBeenCalledWith('Cambridge Heath Rd, London E2 9PA', true);
  });

  it('주소만 적어도 찾을 수 있다', async () => {
    const findPlace = vi.fn(async () => ({
      ok: true as const,
      place: { name: '', address: 'SW11 5TN', location: { lat: 51.4, lng: -0.16 } },
    }));
    setup({ placeName: '', address: 'SW11 5TN', findPlace });

    // 집에서 릴스를 보고 등록하는 사람은 우편번호만 압니다. 이름으로만
    // 찾을 수 있으면 그 사람은 여기서 막힙니다.
    expect(screen.getByRole('button', { name: '장소 이름으로 구글에서 찾기' })).toBeEnabled();
    await userEvent.click(screen.getByRole('button', { name: '장소 이름으로 구글에서 찾기' }));
    expect(findPlace).toHaveBeenCalledWith('SW11 5TN');
  });

  it('둘 다 비었으면 찾기를 누를 수 없다', () => {
    setup({ placeName: '  ', address: '  ', findPlace: vi.fn() });

    // 부르면 그대로 요금이 나갑니다. 결과가 뻔한 요청은 보내지 않습니다.
    expect(screen.getByRole('button', { name: '장소 이름으로 구글에서 찾기' })).toBeDisabled();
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

    await userEvent.click(screen.getByRole('button', { name: '장소 이름으로 구글에서 찾기' }));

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

    await userEvent.click(screen.getByRole('button', { name: '장소 이름으로 구글에서 찾기' }));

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
    await userEvent.click(screen.getByRole('button', { name: '장소 이름으로 구글에서 찾기' }));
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

    await userEvent.click(screen.getByRole('button', { name: '장소 이름으로 구글에서 찾기' }));
    await screen.findByText(/Battersea Arts Centre/);
    await userEvent.click(screen.getByRole('button', { name: '장소 이름으로 구글에서 찾기' }));

    await screen.findByText('못 찾았어요.');
    expect(screen.queryByText(/Battersea Arts Centre/)).not.toBeInTheDocument();
  });

  it('못 찾으면 직접 놓으라고 알려준다', async () => {
    const findPlace = vi.fn(async () => ({ ok: false as const, message: '못 찾았어요.' }));
    const { onLocation } = setup({ placeName: '없는 가게', findPlace });

    await userEvent.click(screen.getByRole('button', { name: '장소 이름으로 구글에서 찾기' }));

    // 편의 기능이지 필수 경로가 아닙니다. 여기서 막히면 안 됩니다.
    expect(await screen.findByText('못 찾았어요.')).toBeInTheDocument();
    expect(onLocation).not.toHaveBeenCalled();
  });

  it('거절 사유를 평소에는 감춘다', async () => {
    setup({ placeName: 'Young V&A', findPlace: rejectedWith('429: Quota exceeded') });

    await userEvent.click(screen.getByRole('button', { name: '장소 이름으로 구글에서 찾기' }));

    // 영문 오류 문장은 이 서비스를 쓰는 사람에게는 읽을 수 없는 글자이고,
    // 프로젝트 번호 같은 내부 값이 섞여 나옵니다.
    expect(await screen.findByText('지금은 찾을 수 없어요.')).toBeInTheDocument();
    expect(screen.queryByText(/Quota exceeded/)).not.toBeInTheDocument();
  });

  it('주소에 debug를 붙이면 거절 사유를 보여준다', async () => {
    window.history.replaceState({}, '', '/?debug');
    setup({ placeName: 'Young V&A', findPlace: rejectedWith('429: Quota exceeded') });

    await userEvent.click(screen.getByRole('button', { name: '장소 이름으로 구글에서 찾기' }));

    // 폰에는 개발자 콘솔이 없습니다. 화면이 유일한 창구라서 감추기만 하면
    // 다음 문제에서 또 이유를 못 봅니다.
    expect(await screen.findByText(/Quota exceeded/)).toBeInTheDocument();
  });

  it('찾는 함수가 없으면 버튼을 그리지 않는다', () => {
    setup({ placeName: 'Young V&A' });

    expect(screen.queryByRole('button', { name: '장소 이름으로 구글에서 찾기' })).not.toBeInTheDocument();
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

describe('주소로 다시 찾기', () => {
  const found = (name: string) =>
    vi.fn(async () => ({
      ok: true as const,
      place: { name, address: 'Middle Temple Ln, London EC4Y 9BT', location: YOUNG_VA },
    }));

  it('사람이 적은 주소가 있으면 그 주소로 찾는 문이 열린다', async () => {
    /*
     * 이름으로 찾은 곳이 틀렸을 때 빠져나오는 유일한 길입니다. 이게 없으면
     * 주소를 아무리 고쳐도 질의는 이름이라 같은 답만 돌아옵니다.
     */
    const findPlace = found('The Lanesborough');
    setup({ placeName: 'The garden room', address: 'EC4Y 9BT', findPlace });

    await userEvent.click(screen.getByRole('button', { name: '이 주소로 찾기' }));

    expect(findPlace).toHaveBeenCalledWith('EC4Y 9BT');
  });

  it('검색이 써넣은 주소로는 열리지 않는다', () => {
    // 구글이 준 주소로 다시 물으면 구조적으로 같은 답이 옵니다.
    setup({
      placeName: 'The garden room',
      address: 'EC4Y 9BT',
      addressFromSearch: true,
      findPlace: vi.fn(),
    });

    expect(screen.queryByRole('button', { name: '이 주소로 찾기' })).toBeNull();
  });

  it('이름이 비어 있으면 열리지 않는다', () => {
    // 그때는 이름으로 찾기 버튼이 이미 주소를 씁니다. 같은 일을 하는 버튼이 둘이 됩니다.
    setup({ placeName: '', address: 'EC4Y 9BT', findPlace: vi.fn() });

    expect(screen.queryByRole('button', { name: '이 주소로 찾기' })).toBeNull();
  });

  it('주소가 비어 있으면 열리지 않는다', () => {
    setup({ placeName: 'The garden room', address: '   ', findPlace: vi.fn() });

    expect(screen.queryByRole('button', { name: '이 주소로 찾기' })).toBeNull();
  });

  it('이름으로 찾기는 여전히 이름만 던진다', async () => {
    // 둘을 합치면 구글이 준 주소가 다음 질의에 다시 들어가 같은 답이 옵니다.
    const findPlace = found('The Lanesborough');
    setup({ placeName: 'The garden room', address: 'EC4Y 9BT', findPlace });

    await userEvent.click(screen.getByRole('button', { name: '장소 이름으로 구글에서 찾기' }));

    expect(findPlace).toHaveBeenCalledWith('The garden room');
  });
});

describe('주소와 핀 대조 안내', () => {
  it('막힌 뒤에는 대조하라고 말한다', () => {
    setup({ address: 'EC4Y 9BT', pinMismatch: true });

    expect(screen.getByRole('alert')).toHaveTextContent('주소와 지도 상 핀 위치가 일치하는지');
  });

  it('평소에는 나오지 않는다', () => {
    // 주소를 고치는 동안 계속 빨간 줄이 떠 있으면 고치는 일을 방해합니다.
    setup({ address: 'EC4Y 9BT' });

    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('무엇이 틀렸다고 말하지 않는다', () => {
    /*
     * 우리는 둘이 어긋났는지 모릅니다. 주소를 나중에 고쳤다는 것만 알 뿐,
     * 고친 주소가 핀 자리와 맞을 수도 있습니다. 아는 것보다 더 말하면
     * 맞게 적은 사람에게 틀렸다고 하는 셈입니다.
     */
    setup({ address: 'EC4Y 9BT', pinMismatch: true });

    const text = screen.getByRole('alert').textContent ?? '';
    expect(text).toContain('확인해주세요');
    expect(text).not.toContain('틀렸');
  });
});

describe('주소 버튼의 자리', () => {
  it('주소 칸 아래에 있다', () => {
    /*
     * 버튼이 무엇 바로 위/아래에 있는지가 곧 그 버튼의 목적어입니다.
     * 처음에는 이름으로 찾기 옆에 붙어 있었는데, 「이 주소로」라고 적혀
     * 있어도 눈에 들어오는 것은 그 위의 이름 칸이었습니다.
     */
    setup({ placeName: 'Dishoom', address: 'WC2H 9FB', findPlace: vi.fn() });

    const field = screen.getByLabelText('주소 또는 우편번호');
    const button = screen.getByRole('button', { name: '이 주소로 찾기' });

    expect(field.compareDocumentPosition(button)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });
});
