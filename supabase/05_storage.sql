-- 후기 사진을 담을 저장소.
--
-- Supabase 대시보드 → SQL Editor에 통째로 붙여넣고 Run 하세요.
-- 여러 번 실행해도 같은 결과가 되도록 썼습니다.
--
-- ---- 왜 버킷이 둘인가 ----
--
-- 승인 전 사진이 공개 주소로 보이면 승인 절차가 있으나 마나입니다. 주소를
-- 아는 사람에게는 이미 공개된 것이고, 사진 주소는 짐작하기 어려울 뿐 비밀이
-- 아닙니다.
--
-- 그래서 올라오는 곳과 보이는 곳을 나눕니다.
--
--   place-photos-pending  비공개. 브라우저가 올리는 자리. 관리자만 봅니다.
--   place-photos          공개. 승인된 사진만 여기로 옮깁니다.
--
-- 옮기는 방식을 택한 이유는 지금 구조 때문입니다. 지도는 브라우저가 Supabase에서
-- 직접 읽습니다. 승인된 사진까지 서명 주소로 주려면 사진마다 서버를 한 번씩
-- 거쳐야 하고, 그러면 "읽기는 곧장, 쓰기는 서버를 거쳐"라는 구조가 깨집니다.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  -- 1MB는 넉넉한 천장입니다. 브라우저가 1600px JPEG로 줄여 올리면 300KB 안팎이
  -- 됩니다. 천장을 두는 이유는 서명 주소가 "이 자리에 올려도 된다"만 허락할 뿐
  -- 무엇을 올리는지는 안 보기 때문입니다. 크기와 형식은 버킷이 봅니다.
  ('place-photos-pending', 'place-photos-pending', false, 1048576, array['image/jpeg']),
  ('place-photos',         'place-photos',         true,  1048576, array['image/jpeg'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- ---- 접근 규칙 ----
--
-- 익명 사용자에게 주는 규칙이 하나도 없습니다. 일부러입니다.
--
-- 브라우저는 서버 함수가 발급한 일회용 업로드 주소로만 올립니다. 그 주소에
-- 담긴 토큰이 "이 버킷의 이 경로에 한 번" 을 허락하고, 규칙을 보지 않습니다.
-- 규칙을 열어두면 토큰 없이도 올릴 수 있는 길이 함께 생깁니다.
--
-- 관리자가 대기 중인 사진을 보는 것도 서버 함수가 만든 짧은 수명의 서명
-- 주소로 합니다. 공개 키로 비공개 버킷을 읽는 규칙을 만들면, 승인 전 사진이
-- 공개 키를 가진 누구에게나 보입니다. 그 키는 브라우저에 그대로 들어 있습니다.

-- 혹시 예전에 열어둔 것이 있으면 닫습니다.
drop policy if exists "후기 사진은 누구나 올린다" on storage.objects;
drop policy if exists "대기 사진을 누구나 읽는다" on storage.objects;

-- 공개 버킷의 읽기만 명시합니다.
--
-- public = true인 버킷은 /object/public/ 경로가 규칙 없이 열리지만, 클라이언트
-- 라이브러리가 목록을 부르는 경로는 규칙을 봅니다. 승인된 사진은 어차피 공개라
-- 여기서 막을 것이 없습니다.
drop policy if exists "승인된 사진은 누구나 읽는다" on storage.objects;
create policy "승인된 사진은 누구나 읽는다"
  on storage.objects for select
  to anon, authenticated
  using (bucket_id = 'place-photos');

-- ---- 확인 ----
--
-- pending이 false(비공개), place-photos가 true(공개)여야 합니다.
-- 둘 다 image/jpeg만, 1048576바이트까지입니다.
select id, public, file_size_limit, allowed_mime_types
from storage.buckets
where id in ('place-photos-pending', 'place-photos')
order by id;

-- storage.objects에 anon으로 걸린 규칙이 select 하나뿐이어야 합니다.
-- insert나 update가 보이면 토큰 없이 올릴 수 있는 길이 열려 있는 것입니다.
select policyname, cmd, roles
from pg_policies
where schemaname = 'storage' and tablename = 'objects'
order by policyname;
