-- 채팅 무인도 시청자 공로 순위 (방송별) — 2026-12-11
-- 새 표 하나만 만듦 (기존 표·멀티·채팅에 영향 없음). 서버(service role)만 읽고 씀 → RLS 켜고 정책 없음.
-- 점수는 서버가 판 기록을 다시 돌려 계산한 값만 들어감 (화면이 보낸 숫자는 안 믿음)
create table if not exists public.island_viewers (
  platform text not null check (platform in ('chzzk','cime','soop')),
  channel_id text not null,
  viewer_id text not null,
  nickname text,
  points int not null default 0,
  games int not null default 0,
  mvp int not null default 0,
  best int not null default 0,
  updated_at timestamptz not null default now(),
  primary key (platform, channel_id, viewer_id)
);
create index if not exists island_viewers_rank_idx on public.island_viewers (platform, channel_id, points desc);
alter table public.island_viewers enable row level security;
