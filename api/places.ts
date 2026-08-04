import { handleSubmit } from './_submitPlace.js';
import { insertPlace, readSupabaseConfig } from './_supabase.js';

/**
 * POST /api/places — 장소 제출을 받습니다.
 *
 * 이 파일은 껍데기입니다. 요청에서 본문을 꺼내고 응답을 만드는 일만 합니다.
 * 판단은 전부 _submitPlace.ts에 있고 그쪽은 서버 없이 테스트됩니다.
 * 처음에 이 껍데기를 웹 표준 서명(Request를 받아 Response를 돌려주는)으로
 * 썼다가 배포에서 FUNCTION_INVOCATION_FAILED로 죽었습니다. 핸들러가 응답을
 * 만들어 돌려줘도 런타임이 그걸 응답으로 인정하지 않았습니다. 나누어 둔
 * 덕분에 이 파일만 갈아끼우고 로직과 테스트는 그대로 뒀습니다.
 *
 * 읽기와 쓰기의 경로가 다릅니다. 승인된 장소를 읽는 것은 브라우저가 Supabase에서
 * 직접 가져오지만, 쓰기는 반드시 여기를 지납니다. 공개 키에는 쓰기 권한이
 * 없어서 브라우저에서 바로 넣는 길은 애초에 막혀 있습니다.
 */

/**
 * 런타임이 넘겨주는 요청과 응답의 모양.
 *
 * @vercel/node를 의존성으로 들이지 않고 쓰는 부분만 적습니다. 타입 하나
 * 때문에 패키지를 지고 가는 값이 나오지 않고, 여기 적힌 것이 우리가 실제로
 * 기대하는 계약의 전부라는 점이 오히려 분명해집니다.
 */
interface ApiRequest extends AsyncIterable<Buffer | string> {
  method?: string;
  /** 런타임이 JSON을 미리 풀어준 경우입니다. 항상 그렇지는 않습니다. */
  body?: unknown;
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
      // 환경변수가 빠진 상태입니다. 사용자 잘못이 아니므로 그렇게 말합니다.
      console.error('[제출] Supabase 환경변수가 없습니다.');
      return send(response, 503, '지금은 받을 수 없어요. 잠시 뒤 다시 보내주세요.');
    }

    const body = await readBody(request);
    const outcome = await handleSubmit(body, {
      insert: (row) => insertPlace(config, row),
      // 사유는 서버 로그에만 남깁니다. 키 값은 여기 담기지 않습니다.
      log: (detail) => console.error('[제출] 저장 실패', detail),
    });

    response.status(outcome.status).json(outcome.body);
  } catch (error) {
    // 여기까지 왔다면 우리가 예상하지 못한 것입니다. 그래도 응답은 남깁니다.
    // 응답 없이 끝나면 사용자는 이유 없는 500 페이지만 봅니다.
    console.error('[제출] 처리 중 예외', error);
    send(response, 500, '문제가 생겼어요. 잠시 뒤 다시 보내주세요.');
  }
}

/**
 * 본문을 읽습니다.
 *
 * 런타임이 JSON을 미리 풀어주는 경우와 그러지 않는 경우가 둘 다 있어서
 * 양쪽을 다 받습니다. 어느 쪽이든 실패하면 null이고, handleSubmit이 그걸
 * "보낸 내용을 읽지 못했어요"로 답합니다.
 */
async function readBody(request: ApiRequest): Promise<unknown> {
  if (request.body !== undefined && request.body !== null) {
    return typeof request.body === 'string' ? parse(request.body) : request.body;
  }

  const chunks: string[] = [];
  for await (const chunk of request) chunks.push(chunk.toString());
  return parse(chunks.join(''));
}

function parse(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function send(response: ApiResponse, status: number, message: string): void {
  response.status(status).json({ message });
}
