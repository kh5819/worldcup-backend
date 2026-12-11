-- 채팅 주식시장 시청자 누적 기록·업적 (방송별) — 2026-12-11 3차
-- 새 표 하나만 만듦 (기존 표·멀티·채팅에 영향 없음). 서버(service role)만 읽고 씀 → RLS 켜고 정책 없음.
-- 판이 끝날 때 그 방송에서 진짜 채팅한 시청자만 (chat-relay 가 거름), 업적은 서버 목록(SK_ACHS)에 있는 것만
create table if not exists public.chatstock_viewers (
  platform text not null check (platform in ('chzzk','cime','soop')),
  channel_id text not null,
  viewer_id text not null,
  nickname text,
  games int not null default 0,
  wins int not null default 0,
  best_worth bigint not null default 0,
  best_pct numeric not null default -100,
  profit_sum bigint not null default 0,
  ach text[] not null default '{}',
  updated_at timestamptz not null default now(),
  primary key (platform, channel_id, viewer_id)
);
create index if not exists chatstock_viewers_rank_idx on public.chatstock_viewers (platform, channel_id, wins desc, best_worth desc);
alter table public.chatstock_viewers enable row level security;
