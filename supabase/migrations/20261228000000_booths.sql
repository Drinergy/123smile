-- Apply with `npx supabase db push`, or paste into the Supabase SQL editor. Safe to run again.
-- Holds names, the layout and the countdown, and passes the notes browsers need to call each other.
-- Photos, video and voices never come here.

-- The first version kept each booth as one document that anyone with the code could rewrite.
do $$ begin
  if exists (select from information_schema.columns where table_schema = 'public' and table_name = 'booths' and column_name = 'state') then
    drop table public.booths;
    drop function if exists public.open_booth(text, jsonb), public.write_booth(text, jsonb, integer);
  end if;
end $$;

create table if not exists public.booths (
  code text primary key check (code ~ '^[2-9A-HJKMNP-Z]{6}$'),
  layout text not null check (layout in ('one', 'two', 'strip', 'grid')),
  owner text not null,
  opener bytea, -- A hash of the address it was opened from, to stop one place opening thousands.
  version integer not null default 1,
  cleared boolean not null default false,
  round_at bigint, -- Null until the host starts. Times are in milliseconds, like the browsers'.
  round_cast jsonb,
  shots bigint[],
  saved text[],
  created_at timestamptz not null default now()
);
create index if not exists booths_created_at on public.booths (created_at);
create index if not exists booths_opener on public.booths (opener);

-- A seat stays after its person leaves while they are in the photos, so nobody else can claim to be them.
create table if not exists public.seats (
  code text not null references public.booths on delete cascade,
  id text not null check (id ~ '^[0-9-]{3,40}$'),
  key bytea not null, -- A hash of the secret that only this person's tab knows.
  name text check (char_length(name) between 1 and 20),
  mic boolean not null default false,
  camera boolean not null default false,
  decorating boolean not null default false,
  joined timestamptz,
  seen timestamptz not null default '-infinity',
  primary key (code, id)
);

create table if not exists public.notes (
  n bigint generated always as identity primary key,
  code text not null references public.booths on delete cascade,
  sender text not null,
  receiver text not null,
  note jsonb not null check (octet_length(note::text) < 20000),
  sent timestamptz not null default now()
);
create index if not exists notes_receiver on public.notes (code, receiver);
create index if not exists notes_sent on public.notes (sent);

-- Nobody reaches the tables themselves. The functions below need the code, and to change anything, the person's secret.
alter table public.booths enable row level security;
alter table public.seats enable row level security;
alter table public.notes enable row level security;
revoke all on public.booths, public.seats, public.notes from anon, authenticated;

create or replace function public.now_ms() returns bigint
language sql volatile set search_path = '' as $$ select floor(extract(epoch from clock_timestamp()) * 1000)::bigint $$;

-- Who is inside. Pages check in every 15 seconds, so a crashed browser loses its seat after 40.
create or replace function public.inside(p_code text) returns setof public.seats
language sql stable set search_path = '' as $$
  select * from public.seats where code = p_code and seen > now() - interval '40 seconds' order by joined, id;
$$;

-- Whoever opened the booth. While they are out, whoever came first, so a booth is never stuck.
-- During a set, someone in the photos, so a latecomer can't clear them.
create or replace function public.host_of(b public.booths) returns text
language sql stable set search_path = '' as $$
  select coalesce(
    (select id from public.inside(b.code) order by coalesce(b.round_cast @> jsonb_build_array(jsonb_build_object('id', id)), false) desc, id = b.owner desc, joined, id limit 1),
    b.owner);
$$;

-- Who may still have unsaved photos open, on a locked phone for example, though they stopped checking in.
-- Leaving on purpose doesn't count, and after ten minutes neither does this.
create or replace function public.away(b public.booths) returns setof text
language sql stable set search_path = '' as $$
  select s.name from public.seats s where s.code = b.code and cardinality(b.shots) > 0 and not s.id = any(b.saved)
    and b.round_cast @> jsonb_build_array(jsonb_build_object('id', s.id)) and s.seen > now() - interval '10 minutes' and s.seen <= now() - interval '40 seconds';
$$;

create or replace function public.show_booth(b public.booths) returns jsonb
language sql volatile set search_path = '' as $$
  select jsonb_build_object(
    'code', b.code, 'layout', b.layout, 'version', b.version, 'cleared', b.cleared, 'now', public.now_ms(),
    'ownerId', b.owner,
    'hostId', public.host_of(b),
    'hostName', (select name from public.seats where code = b.code and id = public.host_of(b)),
    'people', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'name', name, 'mic', mic, 'camera', camera, 'decorating', decorating) order by joined, id) from public.inside(b.code)), '[]'),
    'away', (select coalesce(jsonb_agg(name order by name), '[]') from public.away(b) name),
    'round', case when b.round_at is not null then jsonb_build_object('at', b.round_at, 'cast', b.round_cast, 'shots', b.shots, 'saved', b.saved) end);
$$;

-- The booth, held until this change is done so two changes never collide. Null when there is no such booth.
create or replace function public.hold_booth(p_code text) returns public.booths
language sql volatile set search_path = '' as $$
  select * from public.booths where code = p_code and created_at > now() - interval '24 hours' for update;
$$;

create or replace function public.is_inside(p_code text, p_me text, p_secret text) returns boolean
language sql stable set search_path = '' as $$
  select exists (select from public.inside(p_code) where id = p_me and key = sha256(convert_to(p_secret, 'UTF8')));
$$;

-- False when the code is taken. Also clears out booths older than a day.
create or replace function public.open_booth(p_code text, p_layout text, p_me text, p_secret text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  headers json := nullif(current_setting('request.headers', true), '')::json;
  address inet := trim(split_part(coalesce(headers->>'cf-connecting-ip', headers->>'x-forwarded-for'), ',', 1));
  -- One home has a whole /64 of IPv6 addresses.
  from_here bytea := sha256(convert_to(case when family(address) = 6 then network(set_masklen(address, 64))::text else host(address) end, 'UTF8'));
begin
  delete from public.booths where created_at < now() - interval '24 hours';
  if (select count(*) from public.booths where opener = from_here and created_at > now() - interval '1 hour') >= 40
    or (select count(*) from public.booths) >= 50000 then
    raise exception 'too many booths' using errcode = 'P0429';
  end if;
  insert into public.booths (code, layout, owner, opener) values (p_code, p_layout, p_me, from_here) on conflict (code) do nothing;
  if not found then return false; end if;
  insert into public.seats (code, id, key) values (p_code, p_me, sha256(convert_to(p_secret, 'UTF8')));
  return true;
end $$;

create or replace function public.read_booth(p_code text) returns jsonb
language sql volatile security definer set search_path = '' as $$
  select public.show_booth(b) from public.booths b where code = p_code and created_at > now() - interval '24 hours';
$$;

-- Takes a seat, keeps it, and says whether the microphone and camera are on. A full booth comes back without them in it.
create or replace function public.stay(p_code text, p_me text, p_secret text, p_name text, p_mic boolean, p_camera boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  b public.booths := public.hold_booth(p_code);
  mine bytea := sha256(convert_to(p_secret, 'UTF8'));
  seat public.seats;
  here boolean;
begin
  if b.code is null then return null; end if;
  select * into seat from public.seats where code = p_code and id = p_me;
  if seat.key <> mine then raise exception 'not your seat' using errcode = '42501'; end if;
  here := coalesce(seat.seen > now() - interval '40 seconds', false);
  if not here and (select count(*) from public.inside(p_code)) >= 6 then return public.show_booth(b); end if;
  if seat.id is null then
    delete from public.seats s where s.code = p_code and s.id <> b.owner and s.seen <= now() - interval '40 seconds'
      and not coalesce(b.round_cast @> jsonb_build_array(jsonb_build_object('id', s.id)), false);
  end if;
  insert into public.seats as s (code, id, key, name, mic, camera, joined, seen) values (p_code, p_me, mine, p_name, p_mic, p_camera, clock_timestamp(), now())
    on conflict (code, id) do update set name = p_name, mic = p_mic, camera = p_camera, seen = now(), joined = case when here then s.joined else clock_timestamp() end;
  if not here or (seat.name, seat.mic, seat.camera) is distinct from (p_name, p_mic, p_camera) then
    update public.booths set version = version + 1 where code = p_code returning * into b;
  end if;
  return public.show_booth(b);
end $$;

create or replace function public.leave(p_code text, p_me text, p_secret text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  b public.booths := public.hold_booth(p_code);
begin
  if public.is_inside(p_code, p_me, p_secret) then
    update public.seats set seen = '-infinity', mic = false, camera = false, decorating = false where code = p_code and id = p_me;
    update public.booths set version = version + 1 where code = p_code returning * into b;
  end if;
  return case when b.code is not null then public.show_booth(b) end;
end $$;

-- Everything else someone inside can do. What they may not do, or what comes too late, changes nothing.
create or replace function public.act(p_code text, p_me text, p_secret text, p_what text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  b public.booths := public.hold_booth(p_code);
  is_host boolean;
  in_photos boolean;
  frames integer;
begin
  if b.code is null then return null; end if;
  if not public.is_inside(p_code, p_me, p_secret) then return public.show_booth(b); end if;
  is_host := public.host_of(b) = p_me;
  in_photos := coalesce(b.round_cast @> jsonb_build_array(jsonb_build_object('id', p_me)), false);
  frames := case b.layout when 'one' then 1 when 'two' then 2 when 'strip' then 3 else 6 end;

  if p_what = 'start' and is_host and b.round_at is null then
    -- The cast is fixed now, so nobody's place in the photos moves if someone leaves.
    b.round_at := public.now_ms();
    b.round_cast := (select jsonb_agg(jsonb_build_object('id', id, 'name', name) order by joined, id) from public.inside(p_code));
    b.shots := '{}';
    b.saved := '{}';
    b.cleared := false;
  elsif p_what = 'clear' and is_host and b.round_at is not null and (in_photos or not exists (select from public.away(b))) then
    b.round_at := null;
    b.round_cast := null;
    b.shots := null;
    b.saved := null;
    b.cleared := true;
    update public.seats set decorating = false where code = p_code;
  -- 5500 is one whole count, CYCLE_MS in lib/booth.ts. The 900 gives the tap time to reach every screen.
  elsif p_what = 'tap' and in_photos and cardinality(b.shots) < frames and coalesce(b.shots[cardinality(b.shots)] + 5500 <= public.now_ms(), true) then
    b.shots := b.shots || (public.now_ms() + 900);
  elsif p_what in ('saved', 'unsaved') and in_photos then
    b.saved := array_remove(b.saved, p_me) || case when p_what = 'saved' then array[p_me] else '{}' end;
  elsif p_what in ('decorating', 'decorated') then
    update public.seats set decorating = p_what = 'decorating' where code = p_code and id = p_me;
  else
    return public.show_booth(b);
  end if;

  update public.booths set version = version + 1, cleared = b.cleared, round_at = b.round_at, round_cast = b.round_cast, shots = b.shots, saved = b.saved
    where code = p_code returning * into b;
  return public.show_booth(b);
end $$;

-- Leaves a note for one person inside, or for everyone else inside. The sender is checked here, so nobody can call as someone else.
create or replace function public.send_note(p_code text, p_me text, p_secret text, p_to text, p_note jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.notes where sent < now() - interval '1 minute';
  if not public.is_inside(p_code, p_me, p_secret) or (select count(*) from public.notes where code = p_code) >= 100 then return; end if;
  insert into public.notes (code, sender, receiver, note)
    select p_code, p_me, id, p_note from public.inside(p_code) where id <> p_me and (p_to is null or id = p_to);
end $$;

create or replace function public.take_notes(p_code text, p_me text, p_secret text) returns jsonb
language sql volatile security definer set search_path = '' as $$
  with taken as (delete from public.notes where code = p_code and receiver = p_me and public.is_inside(p_code, p_me, p_secret) returning n, sender, note)
  select coalesce(jsonb_agg(note || jsonb_build_object('from', sender) order by n), '[]') from taken;
$$;

-- Supabase lets the public call every new function. Only these are for them.
revoke execute on function public.now_ms(), public.inside(text), public.host_of(public.booths), public.away(public.booths), public.show_booth(public.booths), public.hold_booth(text), public.is_inside(text, text, text),
  public.open_booth(text, text, text, text), public.read_booth(text), public.stay(text, text, text, text, boolean, boolean), public.leave(text, text, text),
  public.act(text, text, text, text), public.send_note(text, text, text, text, jsonb), public.take_notes(text, text, text) from public, anon, authenticated;
grant execute on function public.open_booth(text, text, text, text), public.read_booth(text), public.stay(text, text, text, text, boolean, boolean), public.leave(text, text, text),
  public.act(text, text, text, text), public.send_note(text, text, text, text, jsonb), public.take_notes(text, text, text) to anon, authenticated;
