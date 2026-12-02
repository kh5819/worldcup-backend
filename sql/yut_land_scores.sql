-- 윷 영토전 랭킹 (2026-12-03, 운영 DB 적용됨) — 서버만 씀 (RLS 켬, 정책 없음)
create table if not exists public.yut_land_scores (
  id bigserial primary key,
  user_id text not null,
  nickname text,
  is_guest boolean not null default false,
  score integer not null default 0,
  lands integer not null default 0,
  coins integer not null default 0,
  rounds integer not null default 16,
  players integer not null default 2,
  team_mode boolean not null default false,
  won boolean not null default false,
  hard boolean not null default false,
  solo boolean not null default false,
  end_by text,
  created_at timestamptz not null default now()
);
create index if not exists yut_land_scores_rank_idx on public.yut_land_scores (rounds, score desc);
alter table public.yut_land_scores enable row level security;
