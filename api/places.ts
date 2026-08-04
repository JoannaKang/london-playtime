import { handleSubmit } from './_submitPlace';
import { insertPlace, readSupabaseConfig } from './_supabase';

/**
 * POST /api/places — 장소 제출을 받습니다.
 *
 * 이 파일은 껍데기입니다. 요청에서 본문을 꺼내고 응답을 만드는 일만 합니다.
 * 판단은 전부 _submitPlace.ts에 있고 그쪽은 서버 없이 테스트됩니다.
 * 이렇게 나눠 두면 배포 환경의 핸들러 서명이 바뀌어도 로직은 그대로입니다.
 *
 * 읽기와 쓰기의 경로가 다릅니다. 승인된 장소를 읽는 것은 브라우저가 Supabase에서
 * 직접 가져오지만, 쓰기는 반드시 여기를 지납니다. 공개 키에는 쓰기 권한이
 * 없어서 브라우저에서 바로 넣는 길은 애초에 막혀 있습니다.
 */

export default async function handler(request: Request): Promise<Response> {
  if (request.method !== 'POST') {
    return json(405, '이 주소로는 보낼 수 없어요.');
  }

  const config = readSupabaseConfig(process.env);
  if (!config) {
    // 환경변수가 빠진 상태입니다. 사용자 잘못이 아니므로 그렇게 말합니다.
    console.error('[제출] Supabase 환경변수가 없습니다.');
    return json(503, '지금은 받을 수 없어요. 잠시 뒤 다시 보내주세요.');
  }

  const body = await readBody(request);
  const { status, body: payload } = await handleSubmit(body, {
    insert: (row) => insertPlace(config, row),
    // 사유는 서버 로그에만 남깁니다. 키 값은 여기 담기지 않습니다.
    log: (detail) => console.error('[제출] 저장 실패', detail),
  });

  return Response.json(payload, { status });
}

/** 본문이 JSON이 아니면 null입니다. handleSubmit이 그걸 400으로 답합니다. */
async function readBody(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    return null;
  }
}

function json(status: number, message: string): Response {
  return Response.json({ message }, { status });
}
