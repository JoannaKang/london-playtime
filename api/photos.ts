import { handlePhotoUpload, PENDING_BUCKET } from './_photoUpload.js';
import { readSupabaseConfig, signPhotoUpload } from './_supabase.js';

/**
 * POST /api/photos — 사진 한 장을 올릴 자리를 내줍니다.
 *
 * 파일 자체는 여기를 지나지 않습니다. 서버는 "이 경로에 한 번" 만 허락하는
 * 주소를 만들어 건네고, 브라우저가 그 주소로 직접 올립니다.
 *
 * 파일을 여기로 받으면 함수의 요청 본문 한도(4.5MB)에 걸립니다. 우리는 미리
 * 줄여 300KB쯤으로 보내지만, 한도 안이라고 해서 지나갈 이유가 생기지는
 * 않습니다 — 지나가면 그만큼 느려지고 그만큼 고장 날 곳이 늘어납니다.
 */

interface ApiRequest {
  method?: string;
}

interface ApiResponse {
  status(code: number): ApiResponse;
  json(payload: unknown): void;
}

export default async function handler(request: ApiRequest, response: ApiResponse) {
  try {
    if (request.method !== 'POST') {
      return send(response, 405, '이 주소로는 보낼 수 없어요.');
    }

    const config = readSupabaseConfig(process.env);
    if (!config) {
      console.error('[사진] Supabase 환경변수가 없습니다.');
      return send(response, 503, '지금은 받을 수 없어요. 잠시 뒤 다시 해주세요.');
    }

    const outcome = await handlePhotoUpload({
      sign: (path) => signPhotoUpload(config, PENDING_BUCKET, path),
      // 사유는 서버 로그에만 남깁니다. 버킷 이름과 키 설정이 들어 있습니다.
      log: (detail) => console.error('[사진] 서명 실패', detail),
    });

    response.status(outcome.status).json(outcome.body);
  } catch (error) {
    console.error('[사진] 처리 중 예외', error);
    send(response, 500, '문제가 생겼어요. 잠시 뒤 다시 해주세요.');
  }
}

function send(response: ApiResponse, status: number, message: string): void {
  response.status(status).json({ message });
}
