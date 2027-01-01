-- Run after 20261231000000_four_people.sql. Safe to run again, and keeps the booths.
-- Four more layouts for Custom, up to two across and four down. The same as LAYOUTS in lib/booth.ts.
alter table public.booths drop constraint if exists booths_layout_check;
alter table public.booths add constraint booths_layout_check check (layout in ('one', 'two', 'strip', 'grid', 'four', 'pair', 'square', 'eight'));

-- `p_at` is the set, and `p_shots` how many photos it had, on the screen of whoever pressed. Null skips the check.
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
  frames := case b.layout when 'one' then 1 when 'two' then 2 when 'pair' then 2 when 'strip' then 3
    when 'four' then 4 when 'square' then 4 when 'eight' then 8 else 6 end;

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
