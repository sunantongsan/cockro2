create table public.potduck_tg_players (
  player_id bigint primary key,
  level integer not null default 1 check (level >= 1),
  points bigint not null default 0 check (points >= 0),
  revision bigint not null default 0,
  moves smallint[] not null default '{}'
);
create table public.potduck_tg_clears (
  player_id bigint not null references public.potduck_tg_players(player_id),
  level integer not null,
  points integer not null check (points = 2000),
  earned_at timestamptz not null default now(),
  primary key (player_id, level)
);
alter table public.potduck_tg_players enable row level security;
alter table public.potduck_tg_clears enable row level security;
revoke all on public.potduck_tg_players, public.potduck_tg_clears from public, anon, authenticated;
grant select,insert,update on public.potduck_tg_players to service_role;
grant select,insert on public.potduck_tg_clears to service_role;

create function public.potduck_tg_sync(p_user bigint, p_level integer default null,
  p_revision bigint default null, p_moves smallint[] default null, p_win boolean default false)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare
  player public.potduck_tg_players;
  conflict boolean := false;
begin
  insert into public.potduck_tg_players(player_id) values (p_user) on conflict do nothing;
  select * into strict player from public.potduck_tg_players where player_id=p_user for update;
  if p_level is not null then
    if p_level=player.level and p_moves=player.moves and not p_win then
      null; -- Acknowledgement may have been lost.
    elsif p_revision is distinct from player.revision or p_level<>player.level then
      conflict := true;
    else
      if p_moves is null or cardinality(p_moves)>256 then raise exception 'Invalid moves'; end if;
      if p_win then
        insert into public.potduck_tg_clears(player_id,level,points) values(p_user,p_level,2000);
      end if;
      update public.potduck_tg_players set
        level=level+case when p_win then 1 else 0 end,
        points=points+case when p_win then 2000 else 0 end,
        moves=case when p_win then '{}'::smallint[] else p_moves end,
        revision=revision+1 where player_id=p_user returning * into player;
    end if;
  end if;
  return jsonb_build_object('level',player.level,'points',player.points,'revision',player.revision,
    'moves',player.moves,'conflict',conflict);
end $$;
revoke all on function public.potduck_tg_sync(bigint,integer,bigint,smallint[],boolean) from public, anon, authenticated;
grant execute on function public.potduck_tg_sync(bigint,integer,bigint,smallint[],boolean) to service_role;
