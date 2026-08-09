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

-- ---------------------------------------------------------------------------
-- 속성이 실제로 얼마나 채워지고 있나
--
-- 정의는 "무엇을 물을 수 있는가"만 말합니다. 사람들이 실제로 답하는지,
-- 어느 쪽으로 답하는지는 여기서만 보입니다. 속성을 더할지 뺄지, 접을지
-- 펼지를 정할 때 근거가 되는 숫자입니다.
--
-- 왜 SQL로 두나 -- PostgREST에는 GROUP BY가 없습니다. 브라우저나 서버
-- 함수에서 이 표를 만들려면 행을 전부 받아 와서 세어야 하는데, 그건
-- 이 질문 하나 때문에 표 전체를 옮기는 일입니다.
-- ---------------------------------------------------------------------------

-- 한 카테고리의 속성별 답 분포. 아래 'class'를 보고 싶은 분류로 바꾸세요.
--
-- 값이 배열인 속성(적합 연령)은 고른 조합이 통째로 한 줄이 됩니다.
-- ["baby","toddler"]와 ["baby"]는 다른 답이라 합치지 않습니다.
select
  a.key            as 속성,
  a.value #>> '{}' as 값,
  count(*)         as 건수
from public.places p,
     lateral jsonb_each(coalesce(p.attributes, '{}'::jsonb)) as a(key, value)
where p.category_slug = 'class'
group by 1, 2
order by 1, 3 desc;

-- 카테고리별로 몇 곳이 있고 그중 몇 곳이 속성을 하나도 안 채웠는지.
--
-- "빈 곳"이 많다는 것은 사람들이 게으르다는 뜻이 아닙니다. 폼이 그
-- 분류에서 물을 것을 못 찾았거나, 물은 것이 다녀온 사람도 모르는
-- 값이라는 뜻입니다. 등록 폼이 "빈칸도 정보예요"라고 명시적으로
-- 허용하고 있으므로 0이 목표가 아닙니다.
select
  category_slug as 분류,
  count(*)      as 전체,
  count(*) filter (where status = 'approved')                             as 지도에_올라감,
  count(*) filter (where coalesce(attributes, '{}'::jsonb) = '{}'::jsonb) as 속성_빈_곳,
  round(
    avg(jsonb_array_length(
      coalesce(jsonb_path_query_array(attributes, '$.keyvalue().key'), '[]'::jsonb)
    )),
    1
  ) as 평균_답한_개수
from public.places
group by category_slug
order by 전체 desc;
