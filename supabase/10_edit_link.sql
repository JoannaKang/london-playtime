-- 정정 제안에 링크를 담을 자리.
--
-- Supabase 대시보드 → SQL Editor에 통째로 붙여넣고 Run 하세요.
-- 여러 번 실행해도 같은 결과가 되도록 썼습니다.
--
-- ---- 왜 changes에 넣지 않는가 ----
--
-- 정정 제안의 changes는 "본 값 → 바꾸자"의 짝입니다. 관리자 카드가 그 둘을
-- 나란히 놓고, 그 사이 누가 먼저 고쳤는지까지 세 값을 비교해 보여줍니다.
--
-- 링크는 그 모양이 아닙니다. 대개 없던 것을 새로 붙이는 일이라 "본 값"이
-- 빈칸이고, 빈칸에서 값으로 가는 변경을 changes에 끼워 넣으면 카드가
-- "없음 → https://..."라는 이상한 줄을 그립니다. 무엇보다 changes의 값은
-- 속성 정의를 거쳐 검증되는데 링크는 정의가 없는 값입니다.
--
-- ---- 왜 배열이 아니라 한 칸인가 ----
--
-- places.links는 배열입니다. 여러 개가 쌓일 수 있으니까요. 그런데 제안
-- 하나는 링크 하나를 더하자는 말입니다. 배열로 받으면 "이 제안이 링크
-- 목록을 통째로 이걸로 바꾸자는 건가, 더하자는 건가"가 모호해집니다.
--
-- 한 칸이면 뜻이 하나입니다. 승인하면 장소의 links에 더합니다.

alter table public.place_edits
  add column if not exists link text;

-- 아무 글자나 들어오면 승인 시점에 장소의 links가 오염됩니다. 서버 함수가
-- 이미 검사하지만, 그 함수만이 유일한 문이라고 믿지 않습니다.
alter table public.place_edits
  drop constraint if exists place_edits_link_is_url;

alter table public.place_edits
  add constraint place_edits_link_is_url
  check (link is null or link ~ '^https?://');

-- ---- 빈 제안 제약을 다시 씁니다 ----
--
-- 08_confirmations.sql이 같은 일을 한 번 했습니다. place_edits_not_empty는
-- "바뀐 것이 하나는 있어야 한다"를 봅니다. 그런데 링크만 더하는 제출은
-- changes가 비어 있고 분류도 안 바꾸고 폐업도 확인도 아니라, 정확히 그
-- 제약에 걸립니다.
--
-- 실제로 걸렸습니다. 컬럼만 만들고 이 줄을 안 써서, 링크만 적어 보낸
-- 제출이 "보내지 못했어요"로 되돌아왔습니다.
--
-- 링크를 더하자는 것도 내용이 있는 제출입니다.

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
  );

-- ---- 확인 ----

select column_name, data_type, is_nullable
from information_schema.columns
where table_schema = 'public' and table_name = 'place_edits' and column_name = 'link';

select conname, pg_get_constraintdef(oid)
from pg_constraint
where conrelid = 'public.place_edits'::regclass and conname = 'place_edits_link_is_url';

select conname, pg_get_constraintdef(oid)
from pg_constraint
where conrelid = 'public.place_edits'::regclass and conname = 'place_edits_not_empty';
