create table public.potduck_tg_ad_attempts (
  id uuid primary key default gen_random_uuid(),
  player_id bigint not null references public.potduck_tg_players(player_id),
  level int not null,
  revision bigint not null,
  created_at timestamptz not null default now(),
  granted_at timestamptz
);
create index potduck_tg_ad_player on public.potduck_tg_ad_attempts(player_id,created_at desc);
alter table public.potduck_tg_ad_attempts enable row level security;
revoke all on public.potduck_tg_ad_attempts from public,anon,authenticated;
grant select,insert,update on public.potduck_tg_ad_attempts to service_role;
create function public.potduck_tg_ad_begin(p_user bigint,p_revision bigint)
returns uuid language plpgsql security invoker set search_path='' as $$
declare attempt uuid;
begin
  -- A stale or excessively frequent start must not supersede an existing attempt.
  perform 1 from public.potduck_tg_players where player_id=p_user and revision=p_revision for update;
  if not found then return null; end if;
  if exists(select from public.potduck_tg_ad_attempts where player_id=p_user and created_at>now()-interval '3 seconds') then return null; end if;
  insert into public.potduck_tg_ad_attempts(player_id,level,revision)
    select p_user,level,revision from public.potduck_tg_players where player_id=p_user returning id into attempt;
  return attempt;
end $$;
create function public.potduck_tg_ad_confirm(p_user bigint,p_id uuid)
returns boolean language plpgsql security invoker set search_path='' as $$
declare a public.potduck_tg_ad_attempts;
begin
  select * into a from public.potduck_tg_ad_attempts where id=p_id and player_id=p_user for update;
  if not found then return false; end if;
  if a.granted_at is not null then return true; end if;
  update public.potduck_tg_players set moves=array_append(moves,(-1)::smallint), revision=revision+1
    where player_id=p_user and level=a.level and revision=a.revision and cardinality(moves)<255;
  if not found then return false; end if;
  update public.potduck_tg_ad_attempts set granted_at=now() where id=p_id;
  return true;
end $$;
revoke all on function public.potduck_tg_ad_begin(bigint,bigint),public.potduck_tg_ad_confirm(bigint,uuid) from public,anon,authenticated;
grant execute on function public.potduck_tg_ad_begin(bigint,bigint),public.potduck_tg_ad_confirm(bigint,uuid) to service_role;
