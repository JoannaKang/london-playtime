-- 시험 삼아 넣은 장소를 지웁니다.
--
-- ⚠️ 이 파일만 데이터를 진짜로 지웁니다. 01~10은 구조만 만들고 아무것도
--    지우지 않습니다. 여기 있는 delete는 되돌릴 수 없습니다.
--
-- 관리자 화면의 "거절"은 지도에서 내릴 뿐 행을 남깁니다. 제출한 사람이 쓴
-- 글을 되살릴 수 있어야 해서 그렇게 만들었습니다. 그런데 기능을 시험하며
-- 같은 장소를 넣었다 뺐다 할 때는 그 행이 계속 쌓이기만 합니다. 그때
-- 쓰라고 둔 파일입니다.
--
-- ---- 함께 지워지는 것 ----
--
-- place_reviews와 place_edits가 places를 on delete cascade로 참조합니다.
-- 장소를 지우면 그 장소의 방문 후기와 정정 제안도 함께 사라집니다.
--
-- 사진 파일은 함께 안 지워집니다. 저장소는 테이블과 별개라 버킷에 그대로
-- 남습니다. 시험 데이터라면 신경 쓸 크기가 아니고, 아래 마지막 절에 남은
-- 것을 찾는 법을 적어뒀습니다.

-- ---- 1단계: 무엇이 지워질지 먼저 봅니다 ----
--
-- 지우기 전에 이걸 먼저 실행하세요. 이름을 잘못 적어 엉뚱한 장소가
-- 걸리는 일이 실제로 일어납니다.

select id, name, status, created_at
from public.places
where name ilike '%여기에 장소 이름%'
order by created_at desc;

-- 딸려 나갈 것들도 함께 봅니다.
select
  p.name,
  (select count(*) from public.place_reviews r where r.place_id = p.id) as 후기,
  (select count(*) from public.place_edits e where e.place_id = p.id)   as 정정
from public.places p
where p.name ilike '%여기에 장소 이름%';

-- ---- 2단계: 위 목록이 맞으면 지웁니다 ----
--
-- id로 지우는 것을 권합니다. 이름은 비슷한 것이 걸릴 수 있지만 id는
-- 하나뿐입니다. 1단계에서 나온 id를 그대로 옮겨 적으세요.

-- delete from public.places
-- where id in ('여기에-id-하나', '여기에-id-둘');

-- ---- 시험 중에 넣은 것을 한 번에 ----
--
-- 오늘 만든 것만 지우는 식입니다. 날짜를 반드시 확인하고 쓰세요.
-- 이 문장 하나로 실제 사용자가 보낸 제출까지 지울 수 있습니다.

-- delete from public.places
-- where created_at >= '2026-08-06'
--   and status <> 'approved';

-- ---- 남은 사진 찾기 ----
--
-- 장소를 지워도 버킷의 파일은 남습니다. 어느 후기에도 매여 있지 않은
-- 파일을 찾아 봅니다. 지우는 문장은 일부러 안 적어뒀습니다 -- 저장소를
-- 손대는 일은 대시보드의 Storage 화면에서 눈으로 보며 하는 편이 낫습니다.

select name, created_at
from storage.objects
where bucket_id in ('place-photos', 'place-photos-pending')
  and not exists (
    select 1
    from public.place_reviews r
    where r.photos::text like '%' || storage.objects.name || '%'
  )
order by created_at desc;
