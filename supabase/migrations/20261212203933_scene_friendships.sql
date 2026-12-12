-- Keep connection data outside the exposed schema. Only the signed-in participant can act.
create table scene_private.friendships (
  id uuid primary key default gen_random_uuid(),
  sender uuid not null references public.scene_members(user_id) on delete cascade,
  recipient uuid references public.scene_members(user_id) on delete cascade,
  invitation uuid unique default gen_random_uuid(),
  expires timestamptz not null default now() + interval '48 hours',
  follow_sender boolean not null default true,
  follow_recipient boolean not null default true,
  compare_sender boolean not null default false,
  compare_recipient boolean not null default false,
  check (sender <> recipient),
  check ((recipient is null) = (invitation is not null))
);
create unique index friend_pair on scene_private.friendships
  (least(sender,recipient),greatest(sender,recipient)) where recipient is not null;
create unique index friend_pending on scene_private.friendships(sender) where recipient is null;
create index friend_recipient on scene_private.friendships(recipient);
create index friend_sender on scene_private.friendships(sender);
create table scene_private.friend_picks (
  id uuid primary key default gen_random_uuid(),
  connection uuid not null references scene_private.friendships on delete cascade,
  author uuid not null,
  title_key text not null,
  title_name text not null,
  created timestamptz not null default now(),
  unique(connection,author,title_key)
);
alter table scene_private.friendships enable row level security;
alter table scene_private.friend_picks enable row level security;
revoke all on scene_private.friendships,scene_private.friend_picks from public,anon,authenticated;

create function scene_private.friend_titles(person uuid)
returns table(title_key text,title_name text)
language sql stable set search_path = '' as $$
  select distinct (e->'title'->>'kind') || ':' || (e->'title'->>'tmdbId'),left(e->'title'->>'name',180)
  from public.scene_libraries l cross join lateral jsonb_each(l.payload->'entries') as entries(k,e)
  where l.user_id=person and e->'saved'='true'::jsonb and e->'title'->>'kind' in ('movie','series')
    and e->'title'->>'tmdbId' ~ '^[1-9][0-9]{0,9}$' and length(e->'title'->>'name')>0
$$;
revoke execute on function scene_private.friend_titles(uuid) from public,anon,authenticated;

create function scene_private.scene_friends(p_action text,p_data jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  relation scene_private.friendships;
  peer uuid;
  flag boolean;
  result jsonb;
begin
  if me is null or scene_private.session_allowed() is not true or
    not exists(select 1 from public.scene_members where user_id=me and active)
  then raise exception 'No active session'; end if;

  if p_action='invite' then
    insert into scene_private.friendships(sender) values(me)
    on conflict (sender) where recipient is null do update set invitation=gen_random_uuid(),expires=now()+interval '48 hours';
  elsif p_action='cancel' then
    delete from scene_private.friendships where sender=me and recipient is null;
  elsif p_action='accept' then
    update scene_private.friendships f set recipient=me,invitation=null
      where invitation=(p_data->>'code')::uuid and recipient is null and expires>now() and sender<>me
        and exists(select 1 from public.scene_members where user_id=f.sender and active);
    if not found then raise exception 'Invalid invite'; end if;
  elsif p_action in ('follow','compare','recommend','remove','withdraw') then
    select * into relation from scene_private.friendships
      where id=(p_data->>'id')::uuid and recipient is not null and me in (sender,recipient) for update;
    if not found then raise exception 'No connection'; end if;
    peer := case when relation.sender=me then relation.recipient else relation.sender end;
    if p_action='remove' then
      delete from scene_private.friendships where id=relation.id;
    elsif p_action='withdraw' then
      delete from scene_private.friend_picks where connection=relation.id and author=me and id=(p_data->>'pick')::uuid;
    elsif not exists(select 1 from public.scene_members where user_id=peer and active) then
      raise exception 'Inactive connection';
    elsif p_action='recommend' then
      if not (case when relation.sender=me then relation.follow_recipient else relation.follow_sender end)
      then raise exception 'Recommendations paused'; end if;
      insert into scene_private.friend_picks(connection,author,title_key,title_name)
        select relation.id,me,t.title_key,t.title_name from scene_private.friend_titles(me) t
        where t.title_key=p_data->>'key' limit 1;
      if not found then raise exception 'Not saved'; end if;
    else
      if jsonb_typeof(p_data->'value') is distinct from 'boolean' then raise exception 'Invalid preference'; end if;
      flag := (p_data->>'value')::boolean;
      update scene_private.friendships set
        follow_sender=case when p_action='follow' and me=sender then flag else follow_sender end,
        follow_recipient=case when p_action='follow' and me=recipient then flag else follow_recipient end,
        compare_sender=case when p_action='compare' and me=sender then flag else compare_sender end,
        compare_recipient=case when p_action='compare' and me=recipient then flag else compare_recipient end
        where id=relation.id;
    end if;
  elsif p_action is distinct from 'list' then raise exception 'Unknown action';
  end if;

  with friends as (
    select f.id, m.user_id as other,
      case when m.display_name like '%@%' then 'Scene member' else coalesce(nullif(trim(m.display_name),''),'Scene member') end as label,
      case when me=sender then follow_sender else follow_recipient end as following,
      case when me=sender then follow_recipient else follow_sender end as receiving,
      case when me=sender then compare_sender else compare_recipient end as sharing,
      case when me=sender then compare_recipient else compare_sender end as shared
    from scene_private.friendships f join public.scene_members m
      on m.user_id=case when me=sender then recipient else sender end and m.active
    where me in (sender,recipient) and recipient is not null
  )
  select jsonb_build_object(
    'invite',(select invitation from scene_private.friendships where sender=me and recipient is null and expires>now()),
    'friends',coalesce((select jsonb_agg(jsonb_build_object(
      'id',f.id,'name',label,'following',following,'receiving',receiving,'sharing',sharing,'sharedByThem',shared,
      'common',case when sharing and shared then array(
        select title_key from scene_private.friend_titles(me) intersect select title_key from scene_private.friend_titles(f.other)
      ) else array[]::text[] end) order by label) from friends f),'[]'::jsonb),
    'picks',coalesce((select jsonb_agg(jsonb_build_object(
       'id',p.id,'friendId',p.connection,'name',p.title_name,'key',p.title_key,'mine',author=me
    ) order by p.created desc) from scene_private.friend_picks p join friends f on f.id=p.connection
       where author=me or f.following),'[]'::jsonb)
  ) into result;
  return result;
end;
$$;
create function public.scene_friends(p_action text,p_data jsonb) returns jsonb
language sql security invoker set search_path = '' as $$
  select scene_private.scene_friends(p_action,p_data);
$$;
revoke all on function scene_private.scene_friends(text,jsonb),public.scene_friends(text,jsonb) from public,anon;
grant execute on function scene_private.scene_friends(text,jsonb),public.scene_friends(text,jsonb) to authenticated;
