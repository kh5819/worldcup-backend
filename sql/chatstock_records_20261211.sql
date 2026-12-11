-- 채팅 주식시장 방송별 부자 랭킹 (2026-12-11)
-- 새 표 하나만 만듦 (기존 표·멀티·채팅에 영향 없음). 서버(service role)만 읽고 씀 → RLS 켜고 정책 없음.
create table if not exists public.chatstock_records (
  id bigserial primary key,
  platform text not null check (platform in ('chzzk','cime','soop')),
  channel_id text not null,
  channel_nick text,
  viewer_id text not null,
  viewer_nick text not null,
  worth bigint not null,
  pct real not null,
  rank int not null,
  players int not null default 0,
  minutes int not null default 10,
  created_at timestamptz not null default now()
);
create index if not exists chatstock_records_channel_idx on public.chatstock_records (platform, channel_id, created_at desc);
alter table public.chatstock_records enable row level security;
