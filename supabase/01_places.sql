-- 장소 테이블과 접근 규칙.
--
-- Supabase 대시보드 → SQL Editor에 통째로 붙여넣고 Run 하세요.
-- 여러 번 실행해도 같은 결과가 되도록 썼습니다.
--
-- 설계 원칙은 CLAUDE.md와 같습니다.
--   고정 코어(이름·주소·좌표·카테고리·승인 상태)는 컬럼으로 강하게 잡고,
--   운영하며 늘어날 속성은 jsonb 한 칸에 담습니다.
--   속성 하나 늘 때마다 마이그레이션을 하고 싶지 않기 때문입니다.

create table if not exists public.places (
  -- CSV로 넣은 장소는 'young-va' 같은 사람이 읽을 수 있는 값을 씁니다.
  -- 다시 가져와도 같은 행을 덮어쓰려면 id가 예측 가능해야 합니다.
  -- 폼으로 들어온 제출은 지을 이름이 없으니 무작위 값을 받습니다.
  id                text primary key default gen_random_uuid()::text,
  schema_version    integer     not null default 1,

  -- ---- 고정 코어 ----
  name              text        not null check (length(btrim(name)) > 0),
  address           text        not null check (length(btrim(address)) > 0),
  -- 좌표 없는 장소는 지도에 찍을 수 없습니다. 그래서 null을 허용하지 않습니다.
  lat               double precision not null check (lat between -90 and 90),
  lng               double precision not null check (lng between -180 and 180),
  -- 카테고리 목록은 운영 중에 바뀝니다. 외래키로 묶으면 카테고리를 지울 때
  -- 장소가 같이 사라지거나 삭제가 막힙니다. slug 문자열로 느슨하게 참조합니다.
  category_slug     text        not null check (length(btrim(category_slug)) > 0),
  summary           text        not null default '',

  -- ---- 유연 확장 ----
  -- 정의에 없는 키는 서버의 validateAttributes가 걸러냅니다.
  -- 데이터베이스는 모양만 보장하고 내용은 애플리케이션이 책임집니다.
  attributes        jsonb       not null default '{}'::jsonb check (jsonb_typeof(attributes) = 'object'),
  tags              text[]      not null default '{}',
  photos            jsonb       not null default '[]'::jsonb check (jsonb_typeof(photos) = 'array'),

  -- 이 값은 서버만 정합니다. 제출자가 지정하지 못하게 기본값을 pending으로 둡니다.
  status            text        not null default 'pending'
                                check (status in ('pending', 'approved', 'rejected')),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

-- 지도가 부르는 질의는 사실상 하나뿐입니다: 승인된 장소 전부.
-- 승인 대기가 쌓여도 이 질의는 느려지지 않아야 합니다.
create index if not exists places_status_idx on public.places (status);

-- 관리자 화면은 오래 기다린 제출부터 봅니다.
create index if not exists places_pending_created_idx
  on public.places (created_at) where status = 'pending';

-- updated_at을 손으로 갱신하면 언젠가 빠뜨립니다. 데이터베이스가 챙기게 합니다.
create or replace function public.touch_updated_at() returns trigger
  language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists places_touch_updated_at on public.places;
create trigger places_touch_updated_at
  before update on public.places
  for each row execute function public.touch_updated_at();

-- ---- 접근 규칙(RLS) ----
--
-- 여기가 이 파일에서 가장 중요한 부분입니다.
-- 공개 키(Publishable key)는 브라우저에 그대로 노출됩니다. 누구나 그 키로
-- 우리 데이터베이스에 말을 걸 수 있습니다. 무엇을 할 수 있는지는 키가 아니라
-- 아래 규칙이 정합니다.
alter table public.places enable row level security;

-- 읽기: 승인된 장소만. 승인 대기 중인 제출은 공개 키로 조회되지 않습니다.
drop policy if exists "승인된 장소는 누구나 읽는다" on public.places;
create policy "승인된 장소는 누구나 읽는다"
  on public.places for select
  to anon, authenticated
  using (status = 'approved');

-- 쓰기 정책은 일부러 하나도 만들지 않습니다.
-- RLS가 켜진 테이블에 정책이 없으면 그 동작은 거부됩니다.
-- 따라서 공개 키로는 insert/update/delete가 전부 막힙니다.
-- 장소 제출은 서버 함수가 Secret key로 처리하고, Secret key는 RLS를 건너뜁니다.
-- 이렇게 해야 validateAttributes를 지나지 않고 저장되는 길이 남지 않습니다.
