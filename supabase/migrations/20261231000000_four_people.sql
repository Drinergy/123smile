-- Run after 20261228200000_late_answers.sql. Safe to run again, and keeps the booths.
-- Room for four instead of six, the same as MAX_PEOPLE in lib/booth.ts. Nobody already inside loses their seat.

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
  if not here and (select count(*) from public.inside(p_code)) + (case when in_photos then 0 else (select count(*) from public.away(b)) end) >= 4 then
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
