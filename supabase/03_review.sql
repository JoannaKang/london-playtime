-- 승인 화면이 쓰는 컬럼 셋.
--
-- Supabase 대시보드 → SQL Editor에 통째로 붙여넣고 Run 하세요.
-- 여러 번 실행해도 같은 결과가 됩니다.

-- 언제 판정했는지.
--
-- created_at은 제출 시각이라 "얼마나 기다렸나"는 알려주지만 "언제 처리했나"는
-- 모릅니다. 되돌리기 창을 재고, 최근 처리한 것을 다시 찾아보려면 필요합니다.
alter table public.places
  add column if not exists reviewed_at timestamptz;

-- 왜 거절했는지.
--
--   spam      광고·스팸
--   duplicate 이미 있는 곳 — 셋 중 유일하게 데이터입니다.
--             같은 곳이 세 번 들어왔다는 건 인기 신호입니다.
--   thin      정보가 부족함 — 나중에 직접 채워 살릴 후보가 됩니다.
--   retired   승인했다가 내린 것
--
-- 카테고리·속성과 달리 이건 정의 문서로 관리하지 않습니다. 사용자에게
-- 보이는 분류가 아니라 관리자 한 명이 자기 기억을 위해 남기는 메모라서,
-- 운영 중에 바뀔 이유가 없습니다. 그래서 열거형이 아니라 CHECK로 묶습니다.
alter table public.places
  add column if not exists review_note text;

alter table public.places
  drop constraint if exists places_review_note_check;

alter table public.places
  add constraint places_review_note_check
  check (review_note is null or review_note in ('spam', 'duplicate', 'thin', 'retired'));

-- 제출된 좌표를 거꾸로 주소로 바꾼 값.
--
-- 승인 화면이 "적은 주소"와 나란히 놓고 대조합니다. 지도에 핀을 찍어 보여주는
-- 것만으로는 부족합니다 — 런던 지도를 폰으로 보면 대부분 정답처럼 보입니다.
-- 우편번호 앞 구역이 다르면 두 글자만 봐도 드러납니다.
--
-- 제출 시점에 서버가 정확히 한 번 부르고 저장합니다. 승인 화면에서 매번
-- 부르면 카드를 넘길 때마다 과금되고, 되돌아볼 때마다 또 나갑니다.
-- 그리고 이 값은 "제출한 순간 그 좌표가 무엇을 뜻했는가"의 기록이기도 합니다.
alter table public.places
  add column if not exists geocoded_address text;

-- ---- 확인 ----
select column_name, data_type, is_nullable
from information_schema.columns
where table_schema = 'public'
  and table_name = 'places'
  and column_name in ('reviewed_at', 'review_note', 'geocoded_address')
order by column_name;
