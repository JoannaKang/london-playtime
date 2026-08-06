-- 시설 정보를 마지막으로 확인한 때.
--
-- Supabase 대시보드 → SQL Editor에 통째로 붙여넣고 Run 하세요.
-- 여러 번 실행해도 같은 결과가 되도록 썼습니다.
--
-- 왜 필요한가
--
-- 지금 시트의 시설 정보에는 언제 적 이야기인지가 없습니다. "하이체어 있음"이
-- 지난달 확인한 것인지 2년 전 등록 때 적힌 것인지 구분이 안 됩니다. 아이를
-- 데리고 갔다가 없으면 그 헛걸음은 되돌릴 수 없습니다.
--
-- 왜 속성마다 두지 않는가
--
-- 속성별로 두면 정확하긴 합니다. "기저귀 갈이대는 지난달, 유모차 반입은
-- 2년 전"까지 말할 수 있으니까요. 그런데 여덟 줄 옆에 날짜가 여덟 개
-- 붙습니다. 아무도 안 읽습니다.
--
-- 고치러 온 사람의 머릿속도 칸별로 나뉘어 있지 않습니다. 목록 전체를 보고
-- 틀린 것을 고치면서 "이 목록이 오늘 기준으로 맞다"고 말하는 것입니다.
-- 그래서 장소당 하나로 두고, 대신 화면 문구를 정직하게 씁니다 --
-- "전부 확인됨"이 아니라 "마지막 확인".

alter table public.places
  add column if not exists facts_checked_at timestamptz;

-- ---- 기존 행 채우기 ----
--
-- now()로 채우면 안 됩니다. 2년 전에 등록되고 아무도 안 가본 장소가
-- "방금 확인됨"이 되어 버립니다 -- 이 기능이 잡으려던 바로 그 거짓말을
-- 컬럼을 만들면서 심는 셈입니다.
--
-- 등록 시각으로 채웁니다. 그 시점에는 누군가 실제로 가보고 적었으니
-- 사실에 가장 가깝고, 오래된 것은 오래된 채로 남습니다.
update public.places
  set facts_checked_at = created_at
  where facts_checked_at is null;

-- 앞으로 들어오는 행은 등록 시각이 곧 확인 시각입니다.
alter table public.places
  alter column facts_checked_at set default now();

-- ---- 확인 ----
--
-- "가장 오래된 확인"이 등록 시각과 같아야 맞습니다. now()에 가까우면
-- 위의 update가 안 돌았거나 잘못 돈 것입니다.
select
  count(*)                                    as 장소_수,
  count(*) filter (where facts_checked_at is null) as 빈_칸,
  min(facts_checked_at)::date                 as 가장_오래된_확인,
  max(facts_checked_at)::date                 as 가장_최근_확인
from public.places;
