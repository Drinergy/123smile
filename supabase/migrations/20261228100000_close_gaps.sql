-- Run after 20261228000000_booths.sql. Safe to run again, and keeps the booths.

alter table public.booths add column if not exists opener_area bytea; -- Like opener, for the whole /48 of IPv6 addresses.
create index if not exists booths_opener_area on public.booths (opener_area);

-- False when the code is taken. Also clears out old booths.
create or replace function public.open_booth(p_code text, p_layout text, p_me text, p_secret text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  headers json := nullif(current_setting('request.headers', true), '')::json;
  address inet := trim(split_part(coalesce(headers->>'cf-connecting-ip', headers->>'x-forwarded-for'), ',', 1));
  -- One home has a whole /64 of IPv6 addresses.
  area bytea := sha256(convert_to(network(set_masklen(address, case when family(address) = 6 then 48 else 32 end))::text, 'UTF8'));
  from_here bytea := sha256(convert_to(case when family(address) = 6 then network(set_masklen(address, 64))::text else host(address) end, 'UTF8'));
begin
  delete from public.booths where created_at < now() - interval '24 hours'
    -- Or that nobody ever stepped into.
    or (created_at < now() - interval '2 hours' and not exists (select from public.seats where seats.code = booths.code and joined is not null));
  -- Phones on mobile data can share one address, so these leave room for a crowd.
  if (select count(*) from public.booths where opener = from_here and created_at > now() - interval '1 hour') >= 40
    or (select count(*) from public.booths where opener_area = area) >= 2000
    -- shortcut: many separate networks together can still fill this, add a CAPTCHA if that happens
    or (select count(*) from public.booths) >= 50000 then
    raise exception 'too many booths' using errcode = 'P0429';
  end if;
  insert into public.booths (code, layout, owner, opener, opener_area) values (p_code, p_layout, p_me, from_here, area) on conflict (code) do nothing;
  if not found then return false; end if;
  insert into public.seats (code, id, key) values (p_code, p_me, sha256(convert_to(p_secret, 'UTF8')));
  return true;
end $$;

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
  if coalesce(btrim(p_name), '') = '' then raise exception 'no name' using errcode = '22023'; end if;
  select * into seat from public.seats where code = p_code and id = p_me;
  if seat.key <> mine then raise exception 'not your seat' using errcode = '42501'; end if;
  here := coalesce(seat.seen > now() - interval '40 seconds', false);
  if not here and (select count(*) from public.inside(p_code)) >= 6 then return public.show_booth(b); end if;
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

-- Leaves a note for one person inside, or for everyone else inside.
create or replace function public.send_note(p_code text, p_me text, p_secret text, p_to text, p_note jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.notes where sent < now() - interval '1 minute';
  if coalesce(p_note->>'type', '') not in ('hi', 'offer', 'answer') or not public.is_inside(p_code, p_me, p_secret) or (select count(*) from public.notes where code = p_code) >= 100 then return; end if;
  insert into public.notes (code, sender, receiver, note)
    select p_code, p_me, id, p_note from public.inside(p_code) where id <> p_me and (p_to is null or id = p_to);
end $$;

create or replace function public.take_notes(p_code text, p_me text, p_secret text) returns jsonb
language sql volatile security definer set search_path = '' as $$
  with taken as (delete from public.notes where code = p_code and receiver = p_me and public.is_inside(p_code, p_me, p_secret) returning n, sender, note)
  select coalesce(jsonb_agg(note || jsonb_build_object('from', sender) order by n), '[]') from taken
    where sender in (select id from public.inside(p_code)); -- Whoever left can't call anyone.
$$;
