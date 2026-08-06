-- "가봤는데 다 맞아요"를 받을 자리.
--
-- Supabase 대시보드 → SQL Editor에 통째로 붙여넣고 Run 하세요.
-- 여러 번 실행해도 같은 결과가 되도록 썼습니다.
--
-- 왜 필요한가
--
-- 지금 정정 폼은 아무것도 안 바꾸면 보내기가 꺼집니다. 그런데 "가봤는데
-- 목록이 다 맞아요"는 버려지면 안 되는 정보입니다 -- facts_checked_at을
-- 새로 고칠 수 있는 유일한 근거이기 때문입니다.
--
-- 그 제출은 changes가 비어 있고 분류도 안 바꾸고 폐업도 아닙니다. 지금
-- 제약(place_edits_not_empty)이 정확히 그 모양을 막고 있어서, 칸을 하나
-- 만들고 제약에 함께 넣어줍니다.

alter table public.place_edits
  add column if not exists confirmed boolean not null default false;

-- ---- 빈 제안 제약을 다시 씁니다 ----
--
-- 확인도 내용이 있는 제출입니다. 바꾸는 것이 없을 뿐이지 "이 목록이 오늘
-- 기준으로 맞다"고 말하고 있습니다.
alter table public.place_edits
  drop constraint if exists place_edits_not_empty;

alter table public.place_edits
  add constraint place_edits_not_empty
  check (
    changes <> '{}'::jsonb
    or category_slug is not null
    or closed
    or confirmed
  );

-- ---- 확인 ----
--
-- 제약이 확인 제출을 통과시키는지 실제로 넣어보고 되돌립니다. 아무 장소나
-- 하나 골라 시험하고 지웁니다 -- 남겨두면 관리자 줄에 가짜가 섭니다.
do $$
declare
  대상 text;
  넣은_id text;
begin
  select id into 대상 from public.places limit 1;
  if 대상 is null then
    raise notice '장소가 없어 시험을 건너뜁니다. 제약만 바뀌었습니다.';
    return;
  end if;

  -- 방금 넣은 행의 id만 붙잡아 그것만 지웁니다. 조건으로 지우면 진짜 확인
  -- 제출까지 함께 사라집니다 -- 이 파일을 나중에 다시 돌릴 때 그렇습니다.
  insert into public.place_edits (place_id, confirmed)
    values (대상, true)
    returning id into 넣은_id;

  delete from public.place_edits where id = 넣은_id;
  raise notice '확인 제출이 제약을 통과합니다.';
end $$;

select
  count(*) filter (where confirmed) as 확인_제출,
  count(*)                          as 전체_제안
from public.place_edits;
