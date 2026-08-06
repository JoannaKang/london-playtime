import { checkAdmin, readAdminConfig } from '../_adminAuth.js';
import { attachThumbs } from '../_attachThumbs.js';
import { linkKind, type PlaceLink } from '../../src/shared/placeLink.js';
import { handleEditDecide } from '../_editDecide.js';
import { handleEditQueue, readQueueKind } from '../_editQueue.js';
import {
  readSupabaseConfig,
  selectEdits,
  selectPlaces,
  updateEdit,
  updatePlace,
  uploadPublicImage,
} from '../_supabase.js';
import { toStoredEdit } from '../../src/shared/placeEditRow.js';

/**
 * /api/admin/edits — 정정 제안 줄을 보고(GET) 판정합니다(POST).
 *
 * 껍데기입니다. 인증을 지나고 판단을 부르는 일만 합니다.
 *
 * 이 파일의 POST가 이 서비스에서 유일하게 승인된 장소를 고치는 길입니다.
 * 그래서 관리자 확인이 가장 먼저입니다 -- 접근 규칙은 여기를 막지 못합니다.
 * 비밀 키가 규칙을 건너뛰기 때문에, 여기서 막지 않으면 아무 데서도
 * 막히지 않습니다.
 *
 * place_edits에는 공개 정책이 하나도 없어서 이 경로가 그 표를 볼 수 있는
 * 유일한 문이기도 합니다.
 */

interface ApiRequest extends AsyncIterable<Buffer | string> {
  method?: string;
  headers?: Record<string, string | string[] | undefined>;
  query?: Record<string, string | string[] | undefined>;
  url?: string;
  body?: unknown;
}

interface ApiResponse {
  status(code: number): ApiResponse;
  json(payload: unknown): void;
}

export default async function handler(request: ApiRequest, response: ApiResponse) {
  try {
    const method = request.method;
    if (method !== 'GET' && method !== 'POST') {
      return send(response, 405, '이 주소로는 할 수 없어요.');
    }

    const adminConfig = readAdminConfig(process.env);
    const supabaseConfig = readSupabaseConfig(process.env);
    if (!adminConfig || !supabaseConfig) {
      console.error('[정정 승인] 환경변수가 없습니다.');
      return send(response, 503, '지금은 열 수 없어요. 잠시 뒤 다시 열어주세요.');
    }

    const admin = await checkAdmin(adminConfig, header(request, 'authorization'));
    if (!admin.ok) return send(response, admin.status, admin.message);

    if (method === 'GET') {
      const outcome = await handleEditQueue(readQueueKind(param(request, 'status')), {
        select: (query) => selectEdits(supabaseConfig, query),
        log: (detail) => console.error('[정정 승인] 조회 실패', detail),
      });

      return void response.status(outcome.status).json(outcome.body);
    }

    const outcome = await handleEditDecide(await readBody(request), {
      loadEdit: async (id) => {
        const found = await selectEdits(
          supabaseConfig,
          `select=changes,category_slug,closed,confirmed,link&id=eq.${encodeURIComponent(id)}&limit=1`,
        );
        if (!found.ok) {
          console.error('[정정 승인] 판정 대상 조회 실패', found.detail);
          return null;
        }
        return readStored(found.rows);
      },
      attachThumbs: (links) =>
        attachThumbs(links, {
          fetch: globalThis.fetch,
          upload: (path, bytes, contentType) =>
            uploadPublicImage(supabaseConfig, path, bytes, contentType),
          log: (detail) => console.error('[정정 승인] 썸네일', detail),
        }),
      loadPlace: async (id) => {
        const found = await selectPlaces(
          supabaseConfig,
          `select=category_slug,attributes,links&id=eq.${encodeURIComponent(id)}&limit=1`,
        );
        if (!found.ok) {
          console.error('[정정 승인] 장소 조회 실패', found.detail);
          return null;
        }
        return readPlace(found.rows);
      },
      /*
       * 지도에 올라가 있는 장소만 고칩니다.
       *
       * 그 사이 내려간 장소를 되살리듯 고치면, 관리자가 장소 줄에서 내린
       * 판단이 정정 줄에서 조용히 뒤집힙니다. 조건에 안 맞으면 0행이
       * 바뀌고 판단 쪽이 그걸 알아봅니다.
       */
      updatePlace: (id, patch) => updatePlace(supabaseConfig, id, 'approved', patch),
      updateEdit: (id, from, patch) => updateEdit(supabaseConfig, id, from, patch),
      log: (detail) => console.error('[정정 승인] 판정 실패', detail),
    });

    response.status(outcome.status).json(outcome.body);
  } catch (error) {
    // 응답 없이 끝나면 관리자는 이유 없는 500 페이지만 봅니다.
    console.error('[정정 승인] 처리 중 예외', error);
    send(response, 500, '문제가 생겼어요. 잠시 뒤 다시 해주세요.');
  }
}

/** 헤더는 런타임에 따라 배열로 올 수 있습니다. */
function header(request: ApiRequest, name: string): string | undefined {
  return first(request.headers?.[name]);
}

/**
 * 주소의 물음표 뒤 값.
 *
 * 런타임이 미리 풀어주면 그것을 쓰고, 아니면 주소에서 직접 읽습니다.
 * 어느 쪽인지 가정하지 않습니다 -- 그 가정 하나가 틀려서 함수가 통째로
 * 죽는 일을 이미 겪었습니다.
 */
function param(request: ApiRequest, name: string): string | undefined {
  const ready = first(request.query?.[name]);
  if (ready !== undefined) return ready;

  const query = request.url?.split('?')[1];
  return query ? (new URLSearchParams(query).get(name) ?? undefined) : undefined;
}

function first(raw: string | string[] | undefined): string | undefined {
  return Array.isArray(raw) ? raw[0] : raw;
}

/** 판정할 제안의 알맹이. 장소는 따로, 판정 직전에 다시 읽습니다. */
function readStored(rows: unknown) {
  if (!Array.isArray(rows) || rows.length === 0) return null;
  return toStoredEdit(rows[0]);
}

/** 지금 장소. 분류를 못 읽으면 반영할 기준이 없습니다. */
function readPlace(rows: unknown) {
  if (!Array.isArray(rows) || rows.length === 0) return null;
  const { category_slug, attributes, links } = rows[0] as Record<string, unknown>;
  if (typeof category_slug !== 'string' || category_slug.length === 0) return null;

  return {
    categorySlug: category_slug,
    attributes:
      typeof attributes === 'object' && attributes !== null && !Array.isArray(attributes)
        ? (attributes as Record<string, never>)
        : {},
    // 더할 때 중복을 피하려면 지금 달린 것을 알아야 합니다.
    links: toPlaceLinks(links),
  };
}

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

/** 지금 달려 있는 링크. 모양이 어긋난 원소는 버립니다. */
function toPlaceLinks(raw: unknown): PlaceLink[] {
  if (!Array.isArray(raw)) return [];

  return raw.flatMap((item) => {
    if (typeof item !== 'object' || item === null) return [];
    const { url, kind } = item as Record<string, unknown>;
    if (typeof url !== 'string' || url.length === 0) return [];

    return [{ url, kind: kind === 'video' || kind === 'page' ? kind : linkKind(url) }];
  });
}
