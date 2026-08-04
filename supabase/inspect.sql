-- 저장된 장소를 있는 그대로 보여줍니다. 아무것도 바꾸지 않습니다.
--
-- 승인 화면이 "지금 볼 게 없어요"라고 하는데 테이블에는 행이 있을 때 씁니다.
-- 서버가 행을 받고도 버리는 경우가 있는데, 그 판단이 아래 값들만 봅니다.
--
--   lat, lng          숫자가 아니면 버립니다. 좌표 없는 장소는 지도에
--                     찍을 수 없어서 이 서비스에 존재할 수 없습니다.
--   status            'pending' | 'approved' | 'rejected' 셋 중 하나가
--                     아니면 버립니다.
--   name, category_slug, id  비어 있으면 버립니다.
--
-- "버려짐?" 칸에 '예'가 보이면 그 행이 왜 화면에 안 나오는지가 답입니다.

select
  id,
  name,
  status,
  category_slug,
  lat,
  lng,
  created_at,
  case
    when id is null or length(btrim(id)) = 0 then '예 — id가 비었습니다'
    when name is null or length(btrim(name)) = 0 then '예 — 이름이 비었습니다'
    when category_slug is null or length(btrim(category_slug)) = 0
      then '예 — 카테고리가 비었습니다'
    when lat is null or lng is null then '예 — 좌표가 없습니다'
    when status not in ('pending', 'approved', 'rejected') then '예 — 모르는 상태입니다'
    else '아니오'
  end as "버려짐?"
from public.places
order by created_at desc;

-- 상태별로 몇 건인지.
select status, count(*) as 건수
from public.places
group by status
order by status;
