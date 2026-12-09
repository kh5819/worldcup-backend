-- 2026-12-09 채팅 경주: 시청자 우승 기록 (방송별) + 방송 기록
-- · 서버(비밀 키)만 읽고 씀 (RLS 켜고 정책 없음). 기존 표는 건드리지 않음.
-- · 한 판이 끝나면 서버가 같은 씨앗·기록으로 경주를 다시 돌려 확인한 결과만 chatrace_record() 한 번으로 저장
-- 되돌리기: drop function if exists public.chatrace_record(text, text, text, jsonb); drop table if exists public.chatrace_viewers; drop table if exists public.chatrace_streams;
create table if not exists public.chatrace_viewers (
  channel_key text not null,               -- "플랫폼:채널아이디"
  viewer_id text not null,                 -- 방송 플랫폼의 시청자 아이디
  platform text,
  nickname text,
  stream_nick text,                        -- 그 방송 이름 (전체 순위에 같이 보여 줌)
  races integer not null default 0,
  wins integer not null default 0,         -- 시청자 중 1등
  podiums integer not null default 0,      -- 시청자 중 3등 안
  best_place integer,
  last_win_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (channel_key, viewer_id)
);
create index if not exists idx_chatrace_viewers_ch on public.chatrace_viewers (channel_key, wins desc, podiums desc);
create index if not exists idx_chatrace_viewers_all on public.chatrace_viewers (wins desc, podiums desc);
alter table public.chatrace_viewers enable row level security;

create table if not exists public.chatrace_streams (
  channel_key text primary key,
  platform text,
  nickname text,
  races integer not null default 0,
  best_field integer not null default 0,   -- 한 판 최다 참가 시청자 수
  total_runners bigint not null default 0, -- 지금까지 달린 시청자 수 합
  updated_at timestamptz not null default now()
);
create index if not exists idx_chatrace_streams_rank on public.chatrace_streams (best_field desc, races desc);
alter table public.chatrace_streams enable row level security;

-- p_rows: [{ "id": 시청자아이디, "nick": 닉네임, "place": 시청자 중 순위(1부터) }]
-- 돌려줌: 3등 안 시청자들의 지금까지 우승·3등 안 횟수
create or replace function public.chatrace_record(p_channel text, p_platform text, p_nick text, p_rows jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare n int; out jsonb;
begin
  n := coalesce(jsonb_array_length(p_rows), 0);
  if p_channel is null or n = 0 or n > 600 then return '[]'::jsonb; end if;
  insert into chatrace_viewers as v (channel_key, viewer_id, platform, nickname, stream_nick, races, wins, podiums, best_place, last_win_at, updated_at)
  select p_channel, left(r->>'id', 64), p_platform, left(r->>'nick', 20), left(p_nick, 30), 1,
         case when (r->>'place')::int = 1 then 1 else 0 end,
         case when (r->>'place')::int <= 3 then 1 else 0 end,
         (r->>'place')::int,
         case when (r->>'place')::int = 1 then now() end, now()
  from jsonb_array_elements(p_rows) r
  where coalesce(r->>'id', '') <> ''
  on conflict (channel_key, viewer_id) do update set
    nickname = excluded.nickname, stream_nick = excluded.stream_nick, races = v.races + 1,
    wins = v.wins + excluded.wins, podiums = v.podiums + excluded.podiums,
    best_place = least(coalesce(v.best_place, excluded.best_place), excluded.best_place),
    last_win_at = coalesce(excluded.last_win_at, v.last_win_at), updated_at = now();
  insert into chatrace_streams as s (channel_key, platform, nickname, races, best_field, total_runners, updated_at)
  values (p_channel, p_platform, left(p_nick, 30), 1, n, n, now())
  on conflict (channel_key) do update set nickname = excluded.nickname, races = s.races + 1,
    best_field = greatest(s.best_field, excluded.best_field), total_runners = s.total_runners + excluded.total_runners, updated_at = now();
  select coalesce(jsonb_agg(jsonb_build_object('id', v.viewer_id, 'wins', v.wins, 'podiums', v.podiums, 'races', v.races)), '[]'::jsonb) into out
  from chatrace_viewers v
  where v.channel_key = p_channel and v.viewer_id in (select left(r->>'id', 64) from jsonb_array_elements(p_rows) r where (r->>'place')::int <= 3);
  return out;
end $$;
revoke all on function public.chatrace_record(text, text, text, jsonb) from public, anon, authenticated;
