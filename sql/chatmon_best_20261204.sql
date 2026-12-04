-- 2026-12-04 채팅 몬스터 습격: 최고 점수 랭킹 (혼자 하기 / 스트리머 연동 따로, 사람(방송)당 1줄)
-- player_key: "solo:언어:회원아이디|guest_..." 또는 "st:언어:플랫폼:채널" (언어 ko/ja/en 별로 랭킹 따로) · 서버(비밀 키)만 읽고 씀 (RLS 켜고 정책 없음). 기존 표는 건드리지 않음.
-- 되돌리기: drop table if exists public.chatmon_best;
create table if not exists public.chatmon_best (
  player_key text primary key,
  mode text not null check (mode in ('solo', 'streamer')),
  lang text not null default 'ko' check (lang in ('ko', 'ja', 'en')),  -- 몬스터 단어 언어
  user_id uuid references auth.users(id) on delete set null,
  platform text,                            -- 스트리머: chzzk / cime / soop
  nickname text,
  best integer not null default 0,          -- 서버가 판을 다시 돌려 확인한 점수
  wave integer not null default 0,
  kills integer not null default 0,
  best_combo integer not null default 0,
  wpm integer not null default 0,           -- 분당 글자
  viewers integer not null default 0,       -- 그 판에 몬스터를 보낸 시청자 수
  games integer not null default 0,
  best_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_chatmon_best_rank on public.chatmon_best (mode, lang, best desc, best_at);
alter table public.chatmon_best enable row level security;
