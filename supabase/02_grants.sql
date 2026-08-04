-- 테이블 권한을 분명하게 적습니다.
--
-- Supabase 대시보드 → SQL Editor에 통째로 붙여넣고 Run 하세요.
-- 여러 번 실행해도 같은 결과가 됩니다.
--
-- 왜 이 파일이 생겼나
--
-- 서버 함수가 제출을 저장하려다 이렇게 거절당했습니다.
--
--   403: permission denied for table places
--
-- 이건 접근 규칙(RLS)이 아닙니다. RLS에서 막히면 "new row violates row-level
-- security policy"라고 나옵니다. 이 문구는 그보다 한 단계 아래, 테이블 권한
-- 자체가 없다는 뜻입니다.
--
-- 01_places.sql은 권한을 건드리지 않았습니다. 새 테이블의 권한을 기본값에
-- 맡겼는데, 그 기본값은 프로젝트가 언제 만들어졌는지에 따라 다릅니다.
-- 보이지 않는 기본값에 기대는 대신 필요한 것을 직접 적습니다.
--
-- 두 층을 구분해서 봐야 합니다.
--
--   권한(GRANT) — 이 역할이 이 테이블을 만질 수 있는가
--   규칙(RLS)   — 만질 수 있다면 어느 행을 만질 수 있는가
--
-- 권한이 없으면 규칙은 볼 기회조차 없습니다. 그래서 아래 순서로 둡니다.

-- ---- 공개 키가 쓰는 역할 ----
--
-- 읽기만 줍니다. 어느 행을 읽을 수 있는지는 01_places.sql의 규칙이 정합니다
-- (승인된 것만). 쓰기 권한은 주지 않습니다 — 공개 키는 브라우저에 그대로
-- 노출되므로, 여기에 쓰기를 주면 누구나 승인을 건너뛰고 지도에 올릴 수
-- 있습니다. 제출은 반드시 서버 함수를 지나 validateAttributes를 통과해야 합니다.
grant select on public.places to anon, authenticated;

revoke insert, update, delete on public.places from anon, authenticated;

-- ---- 서버 함수가 쓰는 역할 ----
--
-- 비밀 키는 접근 규칙을 건너뜁니다. 그래서 이 역할에만 쓰기를 줍니다.
-- 이 키는 서버 함수 안에서만 쓰이고 브라우저로 나가지 않습니다.
grant select, insert, update, delete on public.places to service_role;

-- ---- 확인 ----
--
-- 아래를 함께 실행하면 지금 누가 무엇을 할 수 있는지 표로 나옵니다.
-- anon에 INSERT가 보이면 안 되고, service_role에 INSERT가 없으면 안 됩니다.
select
  grantee,
  string_agg(privilege_type, ', ' order by privilege_type) as 권한
from information_schema.role_table_grants
where table_schema = 'public'
  and table_name = 'places'
  and grantee in ('anon', 'authenticated', 'service_role')
group by grantee
order by grantee;
