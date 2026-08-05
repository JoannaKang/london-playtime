-- 방문 후기 테이블과 접근 규칙.
--
-- Supabase 대시보드 → SQL Editor에 통째로 붙여넣고 Run 하세요.
-- 여러 번 실행해도 같은 결과가 되도록 썼습니다.
--
-- 왜 places.summary 옆에 컬럼을 더하지 않고 테이블을 새로 만드나
--
-- 후기는 장소당 여럿이고 계속 쌓입니다. summary는 등록한 사람이 쓴 한 줄이고
-- 그 자리를 지킵니다. 둘은 같은 종류가 아닙니다 — 하나는 이 장소가 무엇인지에
-- 대한 답이고, 다른 하나는 그 뒤에 다녀온 사람들의 목격담입니다.
--
-- 그래서 summary를 옮기지 않습니다. 마이그레이션이 없고, 이미 승인된 장소가
-- 그대로 동작하며, 후기를 전부 거절해도 장소는 읽을 만한 설명을 갖습니다.

create table if not exists public.place_reviews (
  id                text primary key default gen_random_uuid()::text,

  -- 여기는 진짜 외래키로 묶습니다.
  --
  -- 카테고리를 slug 문자열로 느슨하게 참조한 것과 반대입니다(01_places.sql).
  -- 카테고리는 지워도 장소가 남아야 하지만, 장소가 사라진 후기는 읽을 곳이
  -- 없습니다. "London Fields에 다녀왔는데…"가 London Fields 없이 존재할
  -- 이유가 없으므로 함께 지웁니다.
  place_id          text        not null references public.places(id) on delete cascade,

  -- 길이 규칙은 추천 이유와 같습니다(validateDraft.ts의 10~300자).
  -- 같은 종류의 글에 두 벌의 규칙을 두면 언젠가 한쪽 규칙으로 다른 쪽을 읽습니다.
  --
  -- 하한 10자가 "좋아요"만 쌓이는 것을 막습니다. 상한이 아니라 하한입니다.
  body              text        not null check (length(btrim(body)) between 10 and 300),

  -- [{ url, alt, width, height }] 모양입니다. 최대 두 장은 서버가 셉니다 --
  -- 데이터베이스는 모양만 보장하고 내용은 애플리케이션이 책임집니다.
  photos            jsonb       not null default '[]'::jsonb check (jsonb_typeof(photos) = 'array'),

  -- 장소와 같은 규칙입니다. 서버만 정하고, 승인 전에는 지도에 안 보입니다.
  status            text        not null default 'pending'
                                check (status in ('pending', 'approved', 'rejected')),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  reviewed_at       timestamptz,

  -- 장소 거절 사유와 목록이 다릅니다.
  --
  --   spam    광고·스팸
  --   person  사람이 찍혔어요 -- 후기에만 있습니다. 사진을 받기 때문입니다.
  --   thin    내용이 없어요
  --   retired 승인했다가 내린 것 -- 삭제 요청을 받아들인 경우가 여기입니다.
  --
  -- duplicate가 없습니다. 같은 사실을 두 사람이 쓴 것은 중복이 아니라 확증입니다.
  review_note       text
                                check (review_note is null
                                       or review_note in ('spam', 'person', 'thin', 'retired'))
);

-- 화면이 부르는 질의는 사실상 하나입니다: 이 장소의 승인된 후기를 최신순으로.
create index if not exists place_reviews_public_idx
  on public.place_reviews (place_id, created_at desc) where status = 'approved';

-- 관리자 화면은 오래 기다린 것부터 봅니다. 장소 큐와 같은 규칙입니다.
create index if not exists place_reviews_pending_idx
  on public.place_reviews (created_at) where status = 'pending';

-- 01_places.sql이 만들어 둔 함수를 그대로 씁니다. 두 벌로 두면 언젠가 어긋납니다.
drop trigger if exists place_reviews_touch_updated_at on public.place_reviews;
create trigger place_reviews_touch_updated_at
  before update on public.place_reviews
  for each row execute function public.touch_updated_at();

-- ---- 접근 규칙(RLS) ----
alter table public.place_reviews enable row level security;

drop policy if exists "승인된 후기는 누구나 읽는다" on public.place_reviews;
create policy "승인된 후기는 누구나 읽는다"
  on public.place_reviews for select
  to anon, authenticated
  using (status = 'approved');

-- 부모 장소가 승인되었는지는 여기서 보지 않습니다.
--
-- 지도는 승인된 장소만 그리므로 내려간 장소의 후기를 부를 일이 없고, 후기
-- 본문 자체는 이미 공개용으로 승인된 글입니다. 정책에 상위 조회를 넣으면
-- 모든 후기 조회가 places를 한 번 더 훑습니다.

-- 쓰기 정책은 일부러 하나도 만들지 않습니다.
-- 후기 제출은 서버 함수가 Secret key로 처리합니다. 익명 입력이 검증을 지나지
-- 않고 저장되는 길이 남으면 안 됩니다.

-- ---- 권한(GRANT) ----
--
-- 02_grants.sql과 같은 이유로 명시합니다. 새 테이블의 기본 권한은 프로젝트가
-- 언제 만들어졌는지에 따라 다릅니다. 보이지 않는 기본값에 기대지 않습니다.
grant select on public.place_reviews to anon, authenticated;
revoke insert, update, delete on public.place_reviews from anon, authenticated;
grant select, insert, update, delete on public.place_reviews to service_role;

-- ---- 확인 ----
select grantee, string_agg(privilege_type, ', ' order by privilege_type) as 권한
from information_schema.role_table_grants
where table_schema = 'public'
  and table_name = 'place_reviews'
  and grantee in ('anon', 'authenticated', 'service_role')
group by grantee
order by grantee;
