-- 스냅샷을 담을 자리.
--
-- Supabase 대시보드 → SQL Editor에 통째로 붙여넣고 Run 하세요.
-- 여러 번 실행해도 같은 결과가 되도록 썼습니다.
--
-- ---- 왜 필요한가 ----
--
-- 크론이 매일 행을 지웁니다(api/cron/cleanup.ts). 조건을 두 겹으로 확인하고
-- 확신이 없으면 멈추게 해뒀지만, 지우는 코드의 버그는 되돌릴 수가 없습니다.
-- 대시보드에서 delete 한 줄을 잘못 돌리는 쪽이 더 흔하기도 합니다.
--
-- 그래서 매일 세 테이블을 통째로 json 하나에 담아 여기 둡니다. 파일 이름은
-- 요일이라 일곱 개로 고정되고, 여드레째에는 지난주 같은 요일을 덮어씁니다.
-- 지울 것이 없으니 **지우는 코드를 또 만들지 않아도 됩니다** -- 백업을
-- 관리하려고 삭제 코드를 하나 더 두는 것은 앞뒤가 바뀐 일입니다.
--
-- ---- 반드시 비공개여야 합니다 ----
--
-- 이 파일에는 승인되지 않은 제출이 통째로 들어 있습니다. 남이 쓴 글이고,
-- 아직 아무도 보기로 하지 않은 글입니다. 공개 버킷에 두면 주소를 아는
-- 사람에게 전부 열립니다.
--
-- 정책도 하나 안 만듭니다. 서버 함수가 비밀 키로만 쓰고, 사람이 볼 때는
-- 대시보드에서 봅니다. 공개 키로 읽는 길이 아예 없어야 합니다.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('backups', 'backups', false, 52428800, array['application/json'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- 혹시 예전에 열어둔 것이 있으면 닫습니다.
drop policy if exists "백업을 누구나 읽는다" on storage.objects;

-- ---- 확인 ----
--
-- public이 false여야 합니다. true면 승인 전 제출이 통째로 공개된 상태입니다.
select id, public, file_size_limit, allowed_mime_types
from storage.buckets
where id = 'backups';

-- backups를 가리키는 정책이 한 줄도 없어야 합니다.
select policyname, cmd, roles
from pg_policies
where schemaname = 'storage'
  and tablename = 'objects'
  and qual::text like '%backups%';
