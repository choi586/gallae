-- 액션 게임 스튜디오(choi586/runner-maker)의 공유 게임 저장.
-- 갈래와 같은 프로젝트를 쓰지만 표는 따로 둔다. 로그인 없이 쓰므로 표는 잠그고 함수로만 드나든다.
--  · 기기(owner) 하나당 2개까지
--  · 올린 지 7일이 지나면 열리지 않고, 다음에 누가 올릴 때와 매일 새벽 청소 때 지워진다
--  · 게임 하나는 90만 글자까지, 전체는 400개까지 (한도 보호)

create table if not exists runner_games (
  id text primary key,
  owner text not null,
  title text not null,
  data text not null,
  created_at timestamptz not null default now()
);
create index if not exists runner_games_owner on runner_games (owner);
alter table runner_games enable row level security;

create or replace function runner_mine(p_owner text) returns json
language sql security definer set search_path = public as $$
  select coalesce(json_agg(json_build_object('id', id, 'title', title, 'created_at', created_at, 'expires', created_at + interval '7 days') order by created_at), '[]'::json)
  from runner_games where owner = p_owner and created_at > now() - interval '7 days';
$$;

create or replace function runner_publish(p_owner text, p_title text, p_data text) returns json
language plpgsql security definer set search_path = public as $$
declare
  v_id text;
begin
  if p_owner is null or length(p_owner) < 16 or length(p_owner) > 64 then
    return json_build_object('error', 'owner');
  end if;
  if p_data is null or length(p_data) < 2 or length(p_data) > 900000 then
    return json_build_object('error', 'size');
  end if;
  delete from runner_games where created_at <= now() - interval '7 days';
  if (select count(*) from runner_games where owner = p_owner) >= 2 then
    return json_build_object('error', 'limit', 'games', runner_mine(p_owner));
  end if;
  if (select count(*) from runner_games) >= 400 then
    return json_build_object('error', 'full');
  end if;
  v_id := substr(md5(random()::text || clock_timestamp()::text || p_owner), 1, 10);
  insert into runner_games (id, owner, title, data) values (v_id, p_owner, left(coalesce(p_title, ''), 40), p_data);
  return json_build_object('id', v_id, 'expires', now() + interval '7 days');
end;
$$;

create or replace function runner_get(p_id text) returns json
language sql security definer set search_path = public as $$
  select json_build_object('title', title, 'data', data, 'created_at', created_at, 'expires', created_at + interval '7 days')
  from runner_games where id = p_id and created_at > now() - interval '7 days';
$$;

create or replace function runner_delete(p_owner text, p_id text) returns json
language plpgsql security definer set search_path = public as $$
begin
  delete from runner_games where id = p_id and owner = p_owner;
  return runner_mine(p_owner);
end;
$$;

revoke all on function runner_mine(text), runner_publish(text, text, text), runner_get(text), runner_delete(text, text) from public;
grant execute on function runner_mine(text), runner_publish(text, text, text), runner_get(text), runner_delete(text, text) to anon, authenticated;

-- 매일 새벽 3시(한국 시간) 청소. pg_cron이 켜져 있을 때만 건다.
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('runner-games-cleanup', '5 18 * * *', 'delete from public.runner_games where created_at <= now() - interval ''7 days''');
  end if;
end;
$$;
