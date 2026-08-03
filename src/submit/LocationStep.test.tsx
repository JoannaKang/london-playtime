import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Coordinates } from '../shared/place';
import { LocationStep } from './LocationStep';

const YOUNG_VA: Coordinates = { lat: 51.5296, lng: -0.0553 };

const getCurrentPosition = vi.fn();

beforeEach(() => {
  getCurrentPosition.mockReset();
  vi.stubGlobal('navigator', { geolocation: { getCurrentPosition } });
});

afterEach(() => {
  vi.unstubAllGlobals();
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
    expect(screen.getByText(/핀이 가게 입구에 있나요/)).toBeInTheDocument();
  });

  it('아직 정하지 않았으면 두 가지 방법을 다 알려준다', () => {
    setup();

    expect(screen.getByText(/지도를 움직여 핀을 놓거나/)).toBeInTheDocument();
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

  it('오류를 해당 칸에 붙여 읽어준다', () => {
    setup({ errors: { address: '주소나 우편번호를 적어주세요.' } });

    const input = screen.getByLabelText('주소 또는 우편번호');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAccessibleDescription(/주소나 우편번호를 적어주세요/);
  });
});
