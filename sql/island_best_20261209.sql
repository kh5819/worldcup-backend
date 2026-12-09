-- 2026-12-09 채팅 무인도 생존 투표: 방송 랭킹 (버틴 날수, 방송당 1줄)
-- · 서버(비밀 키)만 읽고 씀 (RLS 켜고 정책 없음). 기존 표는 건드리지 않음.
-- · 점수 = 버틴 턴 수 (하루 3턴, 탈출하면 +9턴). 서버가 같은 씨앗·투표 기록으로 다시 돌려 확인한 값만
-- 되돌리기: drop table if exists public.island_best;
create table if not exists public.island_best (
  player_key text primary key,               -- "st:플랫폼:채널"
  platform text,
  nickname text,
  best_turns integer not null default 0,
  escaped boolean not null default false,
  voters integer not null default 0,         -- 그 판에 투표한 시청자 수
  runs integer not null default 0,
  best_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_island_best_rank on public.island_best (best_turns desc, best_at);
alter table public.island_best enable row level security;
