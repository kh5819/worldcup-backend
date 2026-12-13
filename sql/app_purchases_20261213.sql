-- 앱 구매 기록 (2026-12-13) — 플듀 게임천국 앱 '광고 제거'를 플듀 계정에 저장. 새 테이블만 추가, 기존 테이블은 안 건드림.
-- 서버(비밀 키)만 읽고 씀(RLS 켜고 정책 없음). 영수증 원문은 저장하지 않고 해시만 저장.
create table if not exists public.app_purchases (
  token_hash text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  product_id text not null,
  order_id text,
  purchased_at timestamptz,
  revoked boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists idx_app_purchases_user on public.app_purchases (user_id);
alter table public.app_purchases enable row level security;
revoke all on public.app_purchases from anon, authenticated;
