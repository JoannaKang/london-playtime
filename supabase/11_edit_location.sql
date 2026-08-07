-- 정정 제안에 좌표를 담을 자리.
--
-- Supabase 대시보드 → SQL Editor에 통째로 붙여넣고 Run 하세요.
-- 여러 번 실행해도 같은 결과가 되도록 썼습니다.
--
-- ---- 왜 여는가 ----
--
-- 지금까지 정정으로 고칠 수 있는 것은 분류·속성·링크뿐이었습니다. 핀이
-- 엉뚱한 데 찍힌 장소는 앱 안에서 아무도 고칠 수 없었습니다. 설계는
-- "틀리면 삭제하고 다시 등록하라"였는데, 삭제 경로가 만들어진 적이 없고
-- 만들었더라도 그 장소에 쌓인 후기가 함께 사라집니다. 폐업 처리가 장소를
-- 지우지 않고 내리기만 하는 것과 같은 이유입니다.
--
-- 장소는 실제로 존재하고 좌표만 틀린 경우가 이 칸이 맡는 시나리오입니다.
--
-- ---- 왜 좌표만 열고 이름·주소는 안 여는가 ----
--
-- 이름과 주소는 구글맵이 진실의 출처입니다. 사용자가 고치자고 하면 관리자가
-- 외부에서 확인해야 하고, 그 확인은 판정마다 지도를 열어 대조하는 일입니다.
--
-- 좌표는 성격이 다릅니다. 그 자리에 서 본 사람이 구글맵보다 잘 압니다.
-- 이 서비스는 이미 그 전제 위에 서 있습니다 -- 등록 폼이 손으로 핀을 찍게
-- 하고, 카테고리마다 어디에 맞추라고 알려줍니다(공원은 정문이 아니라
-- 놀이터 자리). 핀을 사람이 찍는 것이 정본인데 정정에서만 막고 있었습니다.
--
-- ---- 왜 changes에 넣지 않는가 ----
--
-- link와 같은 이유이고 한 겹 더 있습니다. changes의 값은 속성 정의를 거쳐
-- 검증되는데 좌표는 정의가 없습니다. 그리고 좌표는 장소의 고정 코어라
-- 컬럼으로 강하게 잡습니다 -- 위경도 둘이 항상 함께 있거나 함께 없어야
-- 하는데, jsonb 안에서는 그 짝을 데이터베이스가 지켜줄 수 없습니다.

alter table public.place_edits
  add column if not exists lat double precision
    check (lat is null or lat between -90 and 90);

alter table public.place_edits
  add column if not exists lng double precision
    check (lng is null or lng between -180 and 180);

-- 위경도는 항상 함께입니다. 하나만 온 제안은 좌표가 아니라 사고입니다.
alter table public.place_edits
  drop constraint if exists place_edits_location_pair;

alter table public.place_edits
  add constraint place_edits_location_pair
  check ((lat is null) = (lng is null));

-- 빈 제안을 막는 검사에 좌표를 더합니다. 이걸 빼면 좌표만 고치자는 제안이
-- "바뀐 내용이 없다"로 거절됩니다.
alter table public.place_edits
  drop constraint if exists place_edits_not_empty;

alter table public.place_edits
  add constraint place_edits_not_empty
  check (
    changes <> '{}'::jsonb
    or category_slug is not null
    or closed
    or confirmed
    or link is not null
    or lat is not null
  );

-- ---- 확인 ----

select column_name, data_type, is_nullable
from information_schema.columns
where table_schema = 'public' and table_name = 'place_edits' and column_name in ('lat', 'lng');

select conname, pg_get_constraintdef(oid)
from pg_constraint
where conrelid = 'public.place_edits'::regclass and conname = 'place_edits_location_pair';

select conname, pg_get_constraintdef(oid)
from pg_constraint
where conrelid = 'public.place_edits'::regclass and conname = 'place_edits_not_empty';
