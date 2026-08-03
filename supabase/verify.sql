-- 01_places.sql이 제대로 적용됐는지 확인합니다.
--
-- 아무것도 바꾸지 않고 읽기만 합니다. 몇 번을 돌려도 안전합니다.
-- SQL Editor에 붙여넣고 Run 하세요. 아래 표와 대조하시면 됩니다.
--
--   항목                      기대값
--   ------------------------ ---------------------------
--   1. 테이블 있음            예
--   2. 컬럼 수                14
--   3. 좌표 필수              예        (좌표 없는 장소는 지도에 못 찍습니다)
--   4. RLS 켜짐               예        (이게 아니오면 데이터베이스가 열려 있습니다)
--   5. 읽기 정책 수           1
--   6. 쓰기 정책 수           0         (0이 맞습니다. 쓰기는 서버 함수만 합니다)
--   7. 저장된 장소 수         0         (아직 아무것도 안 넣었으므로)
--
-- 6번이 0인 것이 실수처럼 보이지만 의도입니다. RLS가 켜진 테이블에 정책이
-- 없으면 그 동작은 거부됩니다. 그래서 브라우저에 노출되는 공개 키로는
-- 저장이 불가능해집니다.

with checks as (
  select 1 as 순번, '1. 테이블 있음' as 항목,
    case when to_regclass('public.places') is not null then '예' else '아니오' end as 값

  union all
  select 2, '2. 컬럼 수', count(*)::text
  from information_schema.columns
  where table_schema = 'public' and table_name = 'places'

  union all
  select 3, '3. 좌표 필수',
    case when count(*) = 2 then '예' else '아니오' end
  from information_schema.columns
  where table_schema = 'public' and table_name = 'places'
    and column_name in ('lat', 'lng') and is_nullable = 'NO'

  union all
  select 4, '4. RLS 켜짐',
    case when bool_or(relrowsecurity) then '예' else '아니오' end
  from pg_class
  where oid = to_regclass('public.places')

  union all
  select 5, '5. 읽기 정책 수', count(*)::text
  from pg_policies
  where schemaname = 'public' and tablename = 'places' and cmd = 'SELECT'

  union all
  select 6, '6. 쓰기 정책 수', count(*)::text
  from pg_policies
  where schemaname = 'public' and tablename = 'places' and cmd <> 'SELECT'

  union all
  select 7, '7. 저장된 장소 수', count(*)::text
  from public.places
)
select 항목, 값 from checks order by 순번;
