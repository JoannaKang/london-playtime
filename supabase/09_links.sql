-- 장소에 딸리는 링크.
--
-- Supabase 대시보드 → SQL Editor에 통째로 붙여넣고 Run 하세요.
-- 여러 번 실행해도 같은 결과가 되도록 썼습니다.
--
-- ---- 왜 컬럼이 아니라 jsonb 배열인가 ----
--
-- 지금 폼은 링크를 하나만 받습니다. 그래서 text 컬럼 하나로도 됩니다.
-- 그런데 실제로 들어올 모양이 이미 둘입니다 -- 릴스를 보고 알게 된 곳에
-- 예약 페이지가 따로 있는 경우가 베이비 클래스에서는 오히려 흔합니다.
--
-- 배열로 두면 두 번째 링크가 생길 때 SQL을 다시 돌릴 필요가 없습니다.
-- 폼이 하나만 보내는 것과 저장이 여럿을 받을 수 있는 것은 별개입니다.
--
-- ---- 왜 스키마 버전을 안 올리는가 ----
--
-- 선택 필드를 더하는 것뿐이라 옮길 문서가 없습니다. 지금 있는 모든 장소는
-- 링크가 없는 상태로 그대로 맞습니다. 마이그레이션이 없는데 버전을 올리면,
-- 있지도 않은 이주 경로를 다음 사람이 찾게 됩니다. photos.width를 더할 때와
-- 같은 판단입니다.
--
-- ---- 각 원소의 모양 ----
--
--   url        http(s)만. 검증은 서버 함수가 합니다.
--   kind       'video' | 'page'. 사용자에게 묻지 않고 호스트에서 정합니다.
--   thumbPath  우리 버킷에 복사해둔 썸네일 경로. 승인할 때 채웁니다.
--   title      링크가 가리키는 글의 제목.
--
-- thumbPath가 원본 주소가 아닌 이유가 중요합니다. 인스타 CDN 주소는 서명된
-- 임시 주소라 만료됩니다. 주소만 저장하면 몇 주 뒤 그림이 통째로 깨집니다.

alter table public.places
  add column if not exists links jsonb not null default '[]'::jsonb;

-- 배열이 아닌 것이 들어오면 화면이 map을 부르다 죽습니다. 모양은 여기서 막습니다.
alter table public.places
  drop constraint if exists places_links_is_array;

alter table public.places
  add constraint places_links_is_array
  check (jsonb_typeof(links) = 'array');

-- ---- 확인 ----
--
-- 컬럼이 생겼고 제약이 붙었는지 봅니다.

select column_name, data_type, column_default
from information_schema.columns
where table_schema = 'public' and table_name = 'places' and column_name = 'links';

select conname, pg_get_constraintdef(oid)
from pg_constraint
where conrelid = 'public.places'::regclass and conname = 'places_links_is_array';
