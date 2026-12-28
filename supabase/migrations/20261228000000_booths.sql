-- Apply with `npx supabase db push`, or paste into the Supabase SQL editor. Safe to run again.
-- Holds names, the layout and the countdown. Photos, video and voices never come here.

create table if not exists public.booths (
  code text primary key check (code ~ '^[2-9A-HJKMNP-Z]{6}$'),
  state jsonb not null check (octet_length(state::text) < 20000),
  version integer not null default 1,
  created_at timestamptz not null default now()
);
create index if not exists booths_created_at on public.booths (created_at);

-- Nobody reads the table itself, or they could list every booth. The functions below need the code.
alter table public.booths enable row level security;
revoke all on public.booths from anon, authenticated;

-- False when the code is taken. Also clears out booths older than a day.
create or replace function public.open_booth(p_code text, p_state jsonb) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.booths where created_at < now() - interval '24 hours';
  insert into public.booths (code, state) values (p_code, p_state) on conflict (code) do nothing;
  return found;
end $$;

-- Null when there is no such booth. `now` lets every screen count down on the same clock.
create or replace function public.read_booth(p_code text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('booth', state, 'version', version, 'now', floor(extract(epoch from clock_timestamp()) * 1000))
  from public.booths where code = p_code and created_at > now() - interval '24 hours';
$$;

-- The new version, or null when someone else changed the booth first.
create or replace function public.write_booth(p_code text, p_state jsonb, p_version integer) returns integer
language sql security definer set search_path = '' as $$
  update public.booths set state = p_state, version = version + 1
  where code = p_code and version = p_version and created_at > now() - interval '24 hours'
  returning version;
$$;

revoke execute on function public.open_booth(text, jsonb), public.read_booth(text), public.write_booth(text, jsonb, integer) from public;
grant execute on function public.open_booth(text, jsonb), public.read_booth(text), public.write_booth(text, jsonb, integer) to anon, authenticated;
