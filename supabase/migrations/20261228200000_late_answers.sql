-- Run after 20261228100000_close_gaps.sql. Safe to run again, and keeps the booths.

-- Who in the photos went quiet, on a locked phone for example, and may still come back.
-- Leaving on purpose doesn't count, and after ten minutes neither does this.
create or replace function public.away(b public.booths) returns setof text
language sql stable set search_path = '' as $$
  select s.name from public.seats s where s.code = b.code and not s.id = any(b.saved)
    and b.round_cast @> jsonb_build_array(jsonb_build_object('id', s.id)) and s.seen > now() - interval '10 minutes' and s.seen <= now() - interval '40 seconds';
$$;

-- Takes a seat, keeps it, and says whether the microphone and camera are on. A full booth comes back without them in it.
create or replace function public.stay(p_code text, p_me text, p_secret text, p_name text, p_mic boolean, p_camera boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  b public.booths := public.hold_booth(p_code);
  mine bytea := sha256(convert_to(p_secret, 'UTF8'));
  seat public.seats;
  here boolean;
  in_photos boolean;
begin
  if b.code is null then return null; end if;
  if coalesce(btrim(p_name), '') = '' then raise exception 'no name' using errcode = '22023'; end if;
  select * into seat from public.seats where code = p_code and id = p_me;
  if seat.key <> mine then raise exception 'not your seat' using errcode = '42501'; end if;
  here := coalesce(seat.seen > now() - interval '40 seconds', false);
  in_photos := coalesce(b.round_cast @> jsonb_build_array(jsonb_build_object('id', p_me)), false);
  -- Newcomers don't get the place of someone in the photos who is only away. Same rule as isFull in lib/booth.ts.
  if not here and (select count(*) from public.inside(p_code)) + (case when in_photos then 0 else (select count(*) from public.away(b)) end) >= 6 then
    return public.show_booth(b);
  end if;
  if seat.id is null then
    -- Seats people left are kept, so nobody can come back as them. Only the oldest go when there are far too many.
    delete from public.seats s using (
      select id from public.seats where code = p_code and id <> b.owner and seen <= now() - interval '40 seconds'
        and not coalesce(b.round_cast @> jsonb_build_array(jsonb_build_object('id', seats.id)), false) order by joined desc offset 200
    ) old where s.code = p_code and s.id = old.id;
  end if;
  insert into public.seats as s (code, id, key, name, mic, camera, joined, seen) values (p_code, p_me, mine, p_name, p_mic, p_camera, clock_timestamp(), now())
    on conflict (code, id) do update set name = p_name, mic = p_mic, camera = p_camera, seen = now(), joined = case when here then s.joined else clock_timestamp() end;
  if not here or (seat.name, seat.mic, seat.camera) is distinct from (p_name, p_mic, p_camera) then
    update public.booths set version = version + 1 where code = p_code returning * into b;
  end if;
  return public.show_booth(b);
end $$;

-- `p_at` is the set, and `p_shots` how many photos it had, on the screen of whoever pressed. Null skips the check.
drop function if exists public.act(text, text, text, text);
create or replace function public.act(p_code text, p_me text, p_secret text, p_what text, p_at bigint default null, p_shots integer default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  b public.booths := public.hold_booth(p_code);
  is_host boolean;
  in_photos boolean;
  frames integer;
begin
  if b.code is null then return null; end if;
  if not public.is_inside(p_code, p_me, p_secret) then return public.show_booth(b); end if;
  -- It arrived late, and was meant for an earlier set or photo.
  if p_at <> coalesce(b.round_at, 0) or p_shots <> coalesce(cardinality(b.shots), 0) then return public.show_booth(b); end if;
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
  -- A latecomer can't clear photos someone may still have open.
  elsif p_what = 'clear' and is_host and b.round_at is not null and (in_photos or cardinality(b.shots) = 0 or not exists (select from public.away(b))) then
    b.round_at := null;
    b.round_cast := null;
    b.shots := null;
    b.saved := null;
    b.cleared := true;
    update public.seats set decorating = false where code = p_code;
  -- 5500 is one whole count, CYCLE_MS in lib/booth.ts. The 900 gives the tap time to reach every screen.
  elsif p_what = 'tap' and in_photos and cardinality(b.shots) < frames and coalesce(b.shots[cardinality(b.shots)] + 5500 <= public.now_ms(), true) then
    b.shots := b.shots || (public.now_ms() + 900);
  elsif in_photos and (p_what = 'saved' and cardinality(b.shots) = frames and not p_me = any(b.saved) or p_what = 'unsaved' and p_me = any(b.saved)) then
    b.saved := array_remove(b.saved, p_me) || case when p_what = 'saved' then array[p_me] else '{}' end;
  elsif p_what in ('decorating', 'decorated') and exists (select from public.seats where code = p_code and id = p_me and decorating <> (p_what = 'decorating')) then
    update public.seats set decorating = not decorating where code = p_code and id = p_me;
  else
    return public.show_booth(b);
  end if;

  update public.booths set version = version + 1, cleared = b.cleared, round_at = b.round_at, round_cast = b.round_cast, shots = b.shots, saved = b.saved
    where code = p_code returning * into b;
  return public.show_booth(b);
end $$;
grant execute on function public.act(text, text, text, text, bigint, integer) to anon, authenticated;

-- Leaves a note for one person inside, or for everyone else inside. The limit is for each person, so nobody can use up the others'.
create or replace function public.send_note(p_code text, p_me text, p_secret text, p_to text, p_note jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.notes where sent < now() - interval '1 minute' or (code = p_code and sender not in (select id from public.inside(p_code)));
  if coalesce(p_note->>'type', '') not in ('hi', 'offer', 'answer') or not public.is_inside(p_code, p_me, p_secret) or (select count(*) from public.notes where code = p_code and sender = p_me) >= 30 then return; end if;
  insert into public.notes (code, sender, receiver, note)
    select p_code, p_me, id, p_note from public.inside(p_code) where id <> p_me and (p_to is null or id = p_to);
end $$;
