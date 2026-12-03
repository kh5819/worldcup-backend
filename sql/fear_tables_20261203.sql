-- 플듀 공포 진단소 (2026-12-03) — 서버 전용 표 (RLS 켬 · 정책 0 → 공개 키로 못 읽음). 기존 표는 건드리지 않음
create table if not exists public.fr_results (
  id text primary key, owner_key text not null, user_id uuid null references auth.users(id) on delete set null,
  nickname text not null, age int null, avatar jsonb null, avatar_url text null,
  mode text not null check (mode in ('normal','bc')), intensity text not null default 'hot' check (intensity in ('hot','mild')),
  device text not null check (device in ('pc','mobile')), core_ver int not null default 1, seed bigint not null, subject_no int null,
  total int not null, level int not null, type_id text not null, fears jsonb not null, traits jsonb not null, diag jsonb not null,
  is_public boolean not null default true, flagged boolean not null default false, show_age boolean not null default false,
  is_streamer boolean not null default false, bc_id text null, created_at timestamptz not null default now()
);
create index if not exists fr_results_owner_idx on public.fr_results (owner_key, created_at desc);
create index if not exists fr_results_rank_idx on public.fr_results (intensity, total desc) where is_public and not flagged;
create table if not exists public.fr_broadcasts (
  id text primary key, owner_key text not null, user_id uuid null references auth.users(id) on delete set null,
  title text not null, streamer_nick text not null, avatar_url text null, seed bigint not null, intensity text not null default 'hot',
  core_ver int not null default 1, status text not null default 'open' check (status in ('open','final')), closes_at timestamptz not null,
  final_stats jsonb null, finalized_at timestamptz null, created_at timestamptz not null default now()
);
create index if not exists fr_broadcasts_owner_idx on public.fr_broadcasts (owner_key, created_at desc);
create table if not exists public.fr_bc_entries (
  bc_id text not null references public.fr_broadcasts(id) on delete cascade, owner_key text not null,
  user_id uuid null references auth.users(id) on delete set null, result_id text null, nickname text not null,
  show_name boolean not null default true, is_member boolean not null default false, is_streamer boolean not null default false,
  device text not null check (device in ('pc','mobile')), total int not null, level int not null, type_id text not null,
  fears jsonb null, traits jsonb null, flagged boolean not null default false, created_at timestamptz not null default now(), primary key (bc_id, owner_key)
);
create table if not exists public.fr_bc_predictions (
  bc_id text not null references public.fr_broadcasts(id) on delete cascade, owner_key text not null, nickname text not null,
  guess numeric(4,1) not null check (guess between 0 and 100), created_at timestamptz not null default now(), primary key (bc_id, owner_key)
);
alter table public.fr_results enable row level security;
alter table public.fr_broadcasts enable row level security;
alter table public.fr_bc_entries enable row level security;
alter table public.fr_bc_predictions enable row level security;
-- 종합 능력 프로필 대표 진단서에 공포 추가 (적용 전 운영의 현재 목록을 확인하고 'fear'만 덧붙일 것)
-- 운영 2026-12-03 현재 목록(clinic2·iq2 포함) + 'fear'
alter table public.ability_profiles drop constraint if exists ability_profiles_rep_kind_check;
alter table public.ability_profiles add constraint ability_profiles_rep_kind_check check (rep_kind = any (array['clinic','iq','mind','sense','know','feel','lingo','gamelab','zombie','bungeo','nunchi','clinic2','iq2','fear']));

-- 회원탈퇴 함수: 운영 원문을 읽어 목록 두 곳에만 덧붙여 다시 만듦
--   방송 목록  'bb','nc'           → + 'clinic2','iq2','fr'
--   결과 목록  'nc_results',        → + 'clinic2_results','clinic2_best','iq2_results','fr_results',
--   (clinic2·iq2 는 원래 빠져 있어서, 기록이 있는 사람이 탈퇴하면 LEFTOVER 오류로 탈퇴가 안 되던 문제도 같이 고침)
do $$
declare d text; n text;
begin
  select pg_get_functiondef('public.account_delete_data(uuid,uuid)'::regprocedure) into d;
  if position('''fr''' in d) > 0 then raise notice 'already patched'; return; end if;
  n := replace(d, '''bb'',''nc''] loop', '''bb'',''nc'',''clinic2'',''iq2'',''fr''] loop');
  n := replace(n, '''nc_results'',', '''nc_results'',''clinic2_results'',''clinic2_best'',''iq2_results'',''fr_results'',');
  if n = d or position('''fr''] loop' in n) = 0 or position('''fr_results''' in n) = 0 then raise exception 'patch target not found'; end if;
  execute n;
end $$;
-- 되돌리기: drop table public.fr_bc_predictions, public.fr_bc_entries, public.fr_broadcasts, public.fr_results;
