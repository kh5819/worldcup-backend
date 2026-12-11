-- 2026-12-11 함정 제작소 TRAP FACTORY: 맵 공방(사용자 맵)·좋아요·신고 + 타임어택 오늘의 기록
-- 새 표만 만듦 (기존 표·데이터는 건드리지 않음). RLS 켜고 정책 없음 → 서버(비밀 키)만 읽고 씀
-- 되돌리기: drop table if exists public.tf_map_reports, public.tf_map_likes, public.tf_maps, public.tf_ta_best;

create table if not exists public.tf_maps (
  id bigint generated always as identity primary key,
  code text not null unique,                 -- 공유 코드 (영문·숫자 6자)
  owner_key text not null,                   -- 회원이면 user_id, 게스트면 guest_id
  user_id uuid references auth.users(id) on delete set null,
  guest_id text,
  nickname text,
  name text not null,
  theme text not null default 'forest',
  def jsonb not null,                        -- rows·objs·env (서버 검사 통과본)
  w smallint not null,
  h smallint not null,
  n_objs smallint not null default 0,
  clear_ms integer,                          -- 만든 사람이 깬 시간 (서버가 다시 돌려 확인한 값)
  plays integer not null default 0,
  clears integer not null default 0,
  likes integer not null default 0,
  reports integer not null default 0,
  status text not null default 'public' check (status in ('public', 'hidden', 'deleted')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_tf_maps_new on public.tf_maps (status, created_at desc);
create index if not exists idx_tf_maps_hot on public.tf_maps (status, likes desc, created_at desc);
create index if not exists idx_tf_maps_owner on public.tf_maps (owner_key, created_at desc);
alter table public.tf_maps enable row level security;

create table if not exists public.tf_map_likes (
  map_id bigint not null references public.tf_maps(id) on delete cascade,
  player_key text not null,
  created_at timestamptz not null default now(),
  primary key (map_id, player_key)
);
alter table public.tf_map_likes enable row level security;

create table if not exists public.tf_map_reports (
  map_id bigint not null references public.tf_maps(id) on delete cascade,
  player_key text not null,
  reason text,
  created_at timestamptz not null default now(),
  primary key (map_id, player_key)
);
alter table public.tf_map_reports enable row level security;

-- 타임어택: 날짜별 한 사람 1줄 (서버가 입력 기록을 다시 돌려 확인한 시간만)
create table if not exists public.tf_ta_best (
  day integer not null,                      -- 20261211
  player_key text not null,
  user_id uuid references auth.users(id) on delete cascade,
  guest_id text,
  nickname text,
  best_ms integer not null,
  tries integer not null default 0,
  best_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (day, player_key),
  check (user_id is not null or guest_id is not null)
);
create index if not exists idx_tf_ta_rank on public.tf_ta_best (day, best_ms, best_at);
alter table public.tf_ta_best enable row level security;
