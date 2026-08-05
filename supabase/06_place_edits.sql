-- 시설 정보 정정 제안 테이블과 접근 규칙.
--
-- Supabase 대시보드 → SQL Editor에 통째로 붙여넣고 Run 하세요.
-- 여러 번 실행해도 같은 결과가 되도록 썼습니다.
--
-- 왜 places를 직접 고치지 않고 테이블을 새로 만드나
--
-- 신규 장소 제출은 places에 status='pending'으로 그냥 들어갑니다. 제출물 자체가
-- 행이라 status 한 칸이면 생애주기가 다 표현됩니다.
--
-- 정정 제안은 다릅니다. 이미 승인돼서 지도에 떠 있는 행에 대한 차이(delta)이고,
-- 자기 행이 없습니다. places를 직접 고치려 들면 셋 중 하나가 됩니다.
--
--   그대로 덮어쓰면   익명 입력이 검증 없이 지도에 즉시 뜹니다.
--   pending으로 되돌리면  정정을 제안했다는 이유로 멀쩡한 장소가 지도에서
--                         사라집니다. 고쳐준 사람에게 벌을 주는 셈입니다.
--   pending_changes 칸 하나를 두면  한 장소에 제안이 하나만 담깁니다. 두 번째
--                         사람이 첫 번째 사람 제안을 조용히 덮어씁니다.
--
-- 마지막 것이 특히 나쁩니다. changes의 from 필드가 바로 그 충돌을 견디려고
-- 있는데, 저장 구조가 제안을 하나밖에 못 들면 그 설계가 무의미해집니다.
--
-- 제안은 한 장소에 여럿이고 시간에 걸쳐 쌓입니다. 칸 하나에 목록을 담을 수
-- 없으니 행이 되고, 행이 모이면 테이블입니다.

create table if not exists public.place_edits (
  id                text primary key default gen_random_uuid()::text,

  -- place_reviews와 같은 이유로 진짜 외래키입니다. 장소가 사라진 뒤의 정정
  -- 제안은 반영할 곳이 없습니다.
  place_id          text        not null references public.places(id) on delete cascade,

  -- 무엇을 무엇으로 바꾸자는가. AttributeChanges 모양입니다(placeEdit.ts).
  --
  --   { "changing_table": { "from": null, "to": "yes" } }
  --
  -- 키가 없으면 안 건드린 것이고, to가 null이면 모름으로 되돌리자는 뜻입니다.
  -- from은 제안한 사람이 화면에서 본 값입니다 -- 그 사이 누가 먼저 고쳤는지
  -- 알아보는 데 씁니다.
  --
  -- 데이터베이스는 "묶음이다"까지만 봅니다. 어떤 키가 올 수 있고 그 값이
  -- 정의에 맞는지는 서버가 카테고리 문서를 읽어 판단합니다 -- 속성 정의가
  -- 운영 중에 계속 바뀌기 때문입니다. 여기에 못 박으면 속성 하나 추가에
  -- 마이그레이션이 필요해집니다.
  changes           jsonb       not null default '{}'::jsonb
                                check (jsonb_typeof(changes) = 'object'),

  -- 카테고리를 바꾸자는 제안. 안 바꾸면 null입니다.
  --
  -- changes 안에 넣지 않고 따로 둡니다. 카테고리는 속성이 아니라 장소의 고정
  -- 코어라 컬럼으로 강하게 잡습니다(CLAUDE.md의 경계). slug 참조는 places와
  -- 같은 이유로 느슨하게 둡니다 -- 카테고리를 지워도 제안이 남아야 합니다.
  category_slug     text,

  -- 문을 닫았다는 신고. 속성 변경과 성격이 다릅니다.
  --
  -- 승인하면 지도에서 내려가므로 되돌리기 비싼 판정입니다. 그래서 이것만
  -- 근거 한 줄을 필수로 받습니다(아래 check).
  closed            boolean     not null default false,

  -- 왜 그렇게 아는지. 속성 변경만이면 없어도 됩니다.
  --
  -- 체크 하나 고치는 데 문장을 쓰라고 하면 아무도 정정하지 않습니다. 속성
  -- 하나는 관리자가 구글맵으로 확인할 수 있습니다. 폐업은 확인이 어렵고
  -- 판정 결과가 무거워서 예외입니다.
  note              text        check (note is null or length(btrim(note)) between 10 and 300),
  constraint place_edits_closed_needs_note
    check (not closed or (note is not null and length(btrim(note)) >= 10)),

  -- 빈 제안이 줄에 서지 않게 합니다. 서버도 막지만, 어느 경로로 들어와도
  -- 관리자가 아무 내용 없는 카드를 넘기는 일은 없어야 합니다.
  constraint place_edits_not_empty
    check (changes <> '{}'::jsonb or category_slug is not null or closed),

  -- 장소·후기와 같은 규칙입니다. 서버만 정합니다.
  status            text        not null default 'pending'
                                check (status in ('pending', 'approved', 'rejected')),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  reviewed_at       timestamptz,

  --   spam    광고·스팸
  --   wrong   사실과 달라요
  --   stale   그새 값이 바뀌었어요 -- 제안자가 본 값이 지금 값과 달라진 경우입니다.
  --
  -- 후기 쪽의 person이 없습니다. 사진을 받지 않기 때문입니다.
  review_note       text
                                check (review_note is null
                                       or review_note in ('spam', 'wrong', 'stale'))
);

-- 관리자 화면은 오래 기다린 것부터 봅니다. 장소·후기 큐와 같은 규칙입니다.
create index if not exists place_edits_pending_idx
  on public.place_edits (created_at) where status = 'pending';

-- 한 장소에 제안이 몇 개나 걸려 있는지 보는 길. 정정 폼이 "이미 검토 중인
-- 제안이 있어요"를 말하려면 이 방향이 필요합니다.
create index if not exists place_edits_place_idx
  on public.place_edits (place_id, created_at desc);

-- 01_places.sql이 만들어 둔 함수를 그대로 씁니다. 두 벌로 두면 언젠가 어긋납니다.
drop trigger if exists place_edits_touch_updated_at on public.place_edits;
create trigger place_edits_touch_updated_at
  before update on public.place_edits
  for each row execute function public.touch_updated_at();

-- ---- 접근 규칙(RLS) ----
alter table public.place_edits enable row level security;

-- 정책을 하나도 만들지 않습니다. 읽기도 쓰기도입니다.
--
-- 후기 테이블에는 "승인된 것은 누구나 읽는다"가 있었습니다. 승인된 후기는
-- 화면에 그리는 것이 목적이니까요. 정정은 반영되고 나면 places에 녹아들어
-- 제안 자체를 보여줄 자리가 없습니다. 지도가 이 테이블을 부를 일이 없습니다.
--
-- 그래서 브라우저는 이 테이블을 아예 만지지 않습니다. 제출은 서버 함수가
-- Secret key로, 조회는 관리자 경로에서만 합니다.

-- ---- 권한(GRANT) ----
--
-- 02_grants.sql과 같은 이유로 명시합니다. 새 테이블의 기본 권한은 프로젝트가
-- 언제 만들어졌는지에 따라 다릅니다. 보이지 않는 기본값에 기대지 않습니다.
revoke select, insert, update, delete on public.place_edits from anon, authenticated;
grant select, insert, update, delete on public.place_edits to service_role;

-- ---- 확인 ----
--
-- anon과 authenticated는 아예 나오지 않아야 맞습니다.
select grantee, string_agg(privilege_type, ', ' order by privilege_type) as 권한
from information_schema.role_table_grants
where table_schema = 'public'
  and table_name = 'place_edits'
  and grantee in ('anon', 'authenticated', 'service_role')
group by grantee
order by grantee;
