import { isInsideServiceArea } from '../shared/serviceArea';
import { createPlaceFinder } from './findPlaceByName';

const YOUNG_VA = { latitude: 51.5296, longitude: -0.0553 };

const okResponse = (body: unknown): Response =>
  ({ ok: true, status: 200, json: async () => body }) as Response;

const found = (overrides: Record<string, unknown> = {}) =>
  okResponse({
    places: [
      {
        displayName: { text: 'Young V&A' },
        formattedAddress: 'Cambridge Heath Rd, London E2 9PA, UK',
        location: YOUNG_VA,
        ...overrides,
      },
    ],
  });

const find = createPlaceFinder('test-key');

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('createPlaceFinder', () => {
  it('찾은 장소의 좌표와 주소를 돌려준다', async () => {
    vi.stubGlobal('fetch', async () => found());

    const result = await find('Young V&A');

    expect(result).toEqual({
      ok: true,
      place: {
        name: 'Young V&A',
        address: 'Cambridge Heath Rd, London E2 9PA, UK',
        location: { lat: 51.5296, lng: -0.0553 },
      },
    });
  });

  it('필요한 항목만 요청한다', async () => {
    const fetchMock = vi.fn(async () => found());
    vi.stubGlobal('fetch', fetchMock);

    await find('Young V&A');

    // 무엇을 요청하느냐가 요금 등급을 정합니다. 사진이나 영업시간까지
    // 달라고 하면 더 비싼 등급으로 올라갑니다.
    const [, options] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    const mask = (options.headers as Record<string, string>)['X-Goog-FieldMask'];
    expect(mask).toBe('places.displayName,places.formattedAddress,places.location');
  });

  it('한 건만 받아온다', async () => {
    const fetchMock = vi.fn(async () => found());
    vi.stubGlobal('fetch', fetchMock);

    await find('Young V&A');

    const body = JSON.parse(
      (fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body as string,
    );
    expect(body.maxResultCount).toBe(1);
    expect(body.textQuery).toBe('Young V&A');
  });

  it('등록 범위를 감싸는 사각형으로 검색을 묶는다', async () => {
    const fetchMock = vi.fn(async () => found());
    vi.stubGlobal('fetch', fetchMock);

    await find('Dishoom');

    // 런던 밖 동명의 가게가 먼저 나오면 엉뚱한 좌표가 조용히 들어갑니다.
    const body = JSON.parse(
      (fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body as string,
    );
    const { low, high } = body.locationRestriction.rectangle;
    expect(isInsideServiceArea({ lat: low.latitude + 0.01, lng: -0.1278 })).toBe(true);
    expect(high.latitude).toBeGreaterThan(low.latitude);
    expect(high.longitude).toBeGreaterThan(low.longitude);
  });

  it('영문 이름으로 받아온다', async () => {
    const fetchMock = vi.fn(async () => found());
    vi.stubGlobal('fetch', fetchMock);

    await find('Young V&A');

    // 장소명은 영문 원본을 유지합니다. 구글맵 검색·길찾기와 일치해야 합니다.
    const body = JSON.parse(
      (fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body as string,
    );
    expect(body.languageCode).toBe('en');
  });

  it('이름이 비었으면 부르지 않는다', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    const result = await find('   ');

    // 부르면 그대로 요금이 나갑니다. 결과가 뻔한 요청은 보내지 않습니다.
    expect(fetchMock).not.toHaveBeenCalled();
    expect(result).toMatchObject({ ok: false });
  });

  it('못 찾으면 직접 놓으라고 알려준다', async () => {
    vi.stubGlobal('fetch', async () => okResponse({ places: [] }));

    // 새로 연 가게나 상호가 아닌 곳은 흔히 못 찾습니다. 막다른 길이 되면 안 됩니다.
    await expect(find('없는 가게')).resolves.toEqual({
      ok: false,
      message: '못 찾았어요. 지도를 움직여 직접 놓아주세요.',
    });
  });

  it('좌표 없는 결과는 못 찾은 것으로 본다', async () => {
    vi.stubGlobal('fetch', async () => found({ location: undefined }));

    // 이름만 채우면 위치를 정한 것으로 착각하게 됩니다.
    await expect(find('Young V&A')).resolves.toMatchObject({ ok: false });
  });

  it('키가 없으면 부르지 않고 다른 길을 알려준다', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    const result = await createPlaceFinder(undefined)('Young V&A');

    expect(fetchMock).not.toHaveBeenCalled();
    expect(result).toMatchObject({ ok: false, message: expect.stringContaining('지도를 움직여') });
  });

  it('거절당하면 이유를 함께 돌려준다', async () => {
    vi.stubGlobal(
      'fetch',
      async () =>
        ({
          ok: false,
          status: 403,
          json: async () => ({
            error: { code: 403, message: 'Requests from referer <empty> are blocked.' },
          }),
        }) as Response,
    );

    // 폰에서는 개발자 콘솔을 볼 수 없습니다. 이유를 감추면 왜 안 되는지
    // 알 방법이 없습니다.
    const result = await find('Young V&A');
    expect(result).toMatchObject({ ok: false });
    expect(result).toHaveProperty('detail', expect.stringContaining('referer'));
  });

  it('이유를 못 읽어도 상태 코드는 남긴다', async () => {
    vi.stubGlobal(
      'fetch',
      async () =>
        ({
          ok: false,
          status: 502,
          json: async () => {
            throw new Error('JSON이 아닙니다');
          },
        }) as unknown as Response,
    );

    const result = await find('Young V&A');
    expect(result).toHaveProperty('detail', 'HTTP 502');
  });

  it('연결이 끊기면 사용자 잘못이 아니라고 말한다', async () => {
    vi.stubGlobal('fetch', async () => {
      throw new Error('network');
    });

    await expect(find('Young V&A')).resolves.toEqual({
      ok: false,
      message: '연결이 끊겼어요. 지도를 움직여 놓아주세요.',
    });
  });

  it('응답 모양이 어긋나도 무너지지 않는다', async () => {
    vi.stubGlobal('fetch', async () => okResponse('이건 객체가 아닙니다'));

    await expect(find('Young V&A')).resolves.toMatchObject({ ok: false });
  });
});
