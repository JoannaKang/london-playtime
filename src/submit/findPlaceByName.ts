import type { Coordinates } from '../shared/place';
import { SERVICE_CENTER, SERVICE_RADIUS_KM } from '../shared/serviceArea';

/**
 * 적은 이름으로 구글에서 장소를 찾습니다.
 *
 * 지금 있는 곳과 등록하려는 곳이 멀면 지도를 밀어서 찾기가 사실상 불가능합니다.
 * 집에서 런던 반대편 카페를 떠올리며 넣는 경우가 그렇습니다.
 *
 * Geocoding이 아니라 Places Text Search를 씁니다. Geocoding은 주소를 좌표로
 * 바꾸는 도구라 "Dishoom Covent Garden" 같은 상호에는 자주 실패합니다.
 * 상호로 찾는 것이 Text Search의 본래 용도입니다.
 *
 * 누를 때만 부릅니다. 타이핑마다 부르는 자동완성과 결정적으로 다른 지점이고,
 * 제출 한 건에 한두 번으로 끝나서 비용이 예측 가능합니다.
 *
 * 찾아준 자리를 그대로 확정하지 않습니다. 구글이 아는 좌표가 가게 정문이
 * 아닐 수 있어서, 지도를 옮겨두기만 하고 확인은 사람이 합니다.
 */

const ENDPOINT = 'https://places.googleapis.com/v1/places:searchText';

/**
 * 받아올 항목을 최소로 좁힙니다.
 *
 * 무엇을 요청하느냐가 요금 등급을 정합니다. 사진이나 영업시간까지 달라고 하면
 * 더 비싼 등급으로 올라가는데, 우리에게 필요한 건 좌표와 주소뿐입니다.
 */
const FIELDS = 'places.displayName,places.formattedAddress,places.location';

/** 위도 1도는 어디서나 대략 이만큼입니다. */
const KM_PER_DEGREE = 111.32;

export interface FoundPlace {
  /** 구글이 아는 이름. 사용자가 적은 것과 다를 수 있어 확인용으로 씁니다. */
  name: string;
  address: string;
  location: Coordinates;
}

export type FindResult =
  | { ok: true; place: FoundPlace }
  | {
      ok: false;
      message: string;
      /**
       * 구글이 알려준 거절 사유. 화면에 작게 덧붙입니다.
       *
       * 폰에서는 개발자 콘솔을 볼 수 없어서, 이걸 감추면 왜 안 되는지 알
       * 방법이 없습니다. 키 제한을 잘못 걸었을 때 여기에 "Requests from
       * referer ...는 차단됨" 같은 문장이 그대로 들어옵니다.
       */
      detail?: string;
    };

export type PlaceFinder = (query: string) => Promise<FindResult>;

export function createPlaceFinder(apiKey: string | undefined): PlaceFinder {
  return async (query: string) => {
    const text = query.trim();
    if (!text) return { ok: false, message: '먼저 장소 이름을 적어주세요.' };
    if (!apiKey) return { ok: false, message: '지금은 찾을 수 없어요. 지도를 움직여 놓아주세요.' };

    try {
      const response = await fetch(ENDPOINT, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'X-Goog-Api-Key': apiKey,
          'X-Goog-FieldMask': FIELDS,
        },
        body: JSON.stringify({
          textQuery: text,
          // 하나만 받습니다. 여러 개를 보여주고 고르게 하면 화면이 하나 더
          // 늘어나는데, 이름을 아는 사람에게 그 화면은 대개 군더더기입니다.
          maxResultCount: 1,
          // 런던 밖 동명의 가게가 먼저 나오지 않게 범위를 묶습니다.
          locationRestriction: { rectangle: serviceRectangle() },
          // 가게 이름은 영문 원본을 유지합니다. 구글맵 검색과 일치해야 합니다.
          languageCode: 'en',
        }),
      });

      if (!response.ok) {
        return {
          ok: false,
          message: '지금은 찾을 수 없어요. 지도를 움직여 놓아주세요.',
          detail: await readError(response),
        };
      }

      const found = readFirstPlace(await response.json());
      if (!found) {
        // 못 찾는 것은 흔한 일입니다. 새로 연 가게나 상호가 아닌 곳이 그렇습니다.
        return { ok: false, message: '못 찾았어요. 지도를 움직여 직접 놓아주세요.' };
      }

      return { ok: true, place: found };
    } catch {
      return { ok: false, message: '연결이 끊겼어요. 지도를 움직여 놓아주세요.' };
    }
  };
}

/** 등록 범위를 감싸는 사각형. 원을 그대로 넘길 수는 없어서 근사합니다. */
function serviceRectangle() {
  const lat = SERVICE_RADIUS_KM / KM_PER_DEGREE;
  const lng = lat / Math.cos((SERVICE_CENTER.lat * Math.PI) / 180);

  return {
    low: { latitude: SERVICE_CENTER.lat - lat, longitude: SERVICE_CENTER.lng - lng },
    high: { latitude: SERVICE_CENTER.lat + lat, longitude: SERVICE_CENTER.lng + lng },
  };
}

/** 응답을 믿지 않습니다. 모양이 조금이라도 어긋나면 못 찾은 것으로 봅니다. */
function readFirstPlace(body: unknown): FoundPlace | null {
  if (typeof body !== 'object' || body === null) return null;

  const { places } = body as { places?: unknown };
  if (!Array.isArray(places) || places.length === 0) return null;

  const first = places[0] as {
    displayName?: { text?: unknown };
    formattedAddress?: unknown;
    location?: { latitude?: unknown; longitude?: unknown };
  };

  const lat = first.location?.latitude;
  const lng = first.location?.longitude;
  // 좌표가 없으면 이 결과는 쓸모가 없습니다. 이름만 채우면 위치를 정한
  // 것으로 착각하게 됩니다.
  if (typeof lat !== 'number' || typeof lng !== 'number') return null;

  return {
    name: typeof first.displayName?.text === 'string' ? first.displayName.text : '',
    address: typeof first.formattedAddress === 'string' ? first.formattedAddress : '',
    location: { lat, lng },
  };
}

/**
 * 거절 사유를 읽습니다.
 *
 * 구글은 {"error":{"code":403,"message":"..."}} 모양으로 돌려줍니다.
 * 이 문장이 대개 무엇을 고쳐야 하는지 그대로 말해줍니다.
 * 키 값은 여기 담기지 않습니다.
 */
async function readError(response: Response): Promise<string> {
  try {
    const body: unknown = await response.json();
    const message = (body as { error?: { message?: unknown } })?.error?.message;
    if (typeof message === 'string' && message.length > 0) return `${response.status}: ${message}`;
  } catch {
    // 본문이 JSON이 아닙니다. 상태 코드만이라도 남깁니다.
  }
  return `HTTP ${response.status}`;
}
