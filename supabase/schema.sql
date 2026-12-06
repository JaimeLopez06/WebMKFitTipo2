create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '',
  role text not null default 'client' check (role in ('admin', 'trainer', 'client')),
  created_at timestamptz not null default now()
);

create table if not exists public.appointments (
  id bigint generated always as identity primary key,
  client_id uuid not null references public.profiles (id) on delete cascade,
  title text not null check (length(trim(title)) between 1 and 120),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  notes text check (notes is null or length(notes) <= 500),
  created_at timestamptz not null default now(),
  constraint appointments_valid_time check (ends_at > starts_at)
);

create table if not exists public.messages (
  id bigint generated always as identity primary key,
  client_id uuid not null references public.profiles (id) on delete cascade,
  sender_id uuid not null references auth.users (id) on delete cascade,
  content text not null check (length(trim(content)) between 1 and 2000),
  trainer_read_at timestamptz,
  created_at timestamptz not null default now()
);

alter table public.messages
  add column if not exists trainer_read_at timestamptz;

create index if not exists appointments_client_starts_at_idx
  on public.appointments (client_id, starts_at);
create index if not exists messages_client_created_at_idx
  on public.messages (client_id, created_at);

create or replace function public.current_user_role()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select role
  from public.profiles
  where id = (select auth.uid())
$$;

revoke all on function public.current_user_role() from public;
grant execute on function public.current_user_role() to authenticated;

create or replace function public.create_client_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name', ''));
  return new;
end;
$$;

drop trigger if exists create_profile_for_new_user on auth.users;
create trigger create_profile_for_new_user
  after insert on auth.users
  for each row execute function public.create_client_profile();

alter table public.profiles enable row level security;
alter table public.appointments enable row level security;
alter table public.messages enable row level security;

drop policy if exists "Users can read permitted profiles" on public.profiles;
create policy "Users can read permitted profiles"
  on public.profiles for select to authenticated
  using (
    id = (select auth.uid())
    or (role = 'client' and public.current_user_role() in ('trainer', 'admin'))
    or public.current_user_role() = 'admin'
  );

drop policy if exists "Clients and trainer can read appointments" on public.appointments;
create policy "Clients and trainer can read appointments"
  on public.appointments for select to authenticated
  using (
    client_id = (select auth.uid())
    or public.current_user_role() = 'trainer'
  );

drop policy if exists "Trainer can add client appointments" on public.appointments;
create policy "Trainer can add client appointments"
  on public.appointments for insert to authenticated
  with check (
    public.current_user_role() = 'trainer'
    and exists (
      select 1
      from public.profiles
      where id = client_id and role = 'client'
    )
  );

drop policy if exists "Clients and trainer can read chat messages" on public.messages;
create policy "Clients and trainer can read chat messages"
  on public.messages for select to authenticated
  using (
    client_id = (select auth.uid())
    or public.current_user_role() = 'trainer'
  );

drop policy if exists "Clients and trainer can send chat messages" on public.messages;
create policy "Clients and trainer can send chat messages"
  on public.messages for insert to authenticated
  with check (
    sender_id = (select auth.uid())
    and (
      (public.current_user_role() = 'client' and client_id = (select auth.uid()))
      or (
        public.current_user_role() = 'trainer'
        and exists (
          select 1
          from public.profiles
          where id = client_id and role = 'client'
        )
      )
    )
  );

revoke update on public.messages from public, anon, authenticated;
grant update (trainer_read_at) on public.messages to authenticated;

drop policy if exists "Trainer can mark client messages as read" on public.messages;
create policy "Trainer can mark client messages as read"
  on public.messages for update to authenticated
  using (
    public.current_user_role() = 'trainer'
    and sender_id = client_id
  )
  with check (
    public.current_user_role() = 'trainer'
    and sender_id = client_id
  );

grant select on public.profiles, public.appointments, public.messages to authenticated;
grant insert on public.appointments, public.messages to authenticated;
grant usage, select on sequence public.appointments_id_seq, public.messages_id_seq to authenticated;

create or replace function public.trainer_conversation_inbox()
returns table (
  client_id uuid,
  client_name text,
  last_message text,
  last_message_at timestamptz,
  last_sender_id uuid,
  unread_count bigint
)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    p.id,
    p.full_name,
    latest.content,
    latest.created_at,
    latest.sender_id,
    unread.total
  from public.profiles p
  left join lateral (
    select m.content, m.created_at, m.sender_id
    from public.messages m
    where m.client_id = p.id
    order by m.created_at desc, m.id desc
    limit 1
  ) latest on true
  left join lateral (
    select count(*) as total
    from public.messages m
    where m.client_id = p.id
      and m.sender_id = p.id
      and m.trainer_read_at is null
  ) unread on true
  where p.role = 'client'
    and public.current_user_role() = 'trainer'
  order by
    (latest.sender_id = p.id) desc nulls last,
    unread.total desc,
    latest.created_at desc nulls last,
    p.full_name;
$$;

revoke all on function public.trainer_conversation_inbox() from public;
grant execute on function public.trainer_conversation_inbox() to authenticated;

do $$
declare
  table_name text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach table_name in array array['appointments', 'messages']
    loop
      if not exists (
        select 1
        from pg_publication_tables
        where pubname = 'supabase_realtime'
          and schemaname = 'public'
          and tablename = table_name
      ) then
        execute format('alter publication supabase_realtime add table public.%I', table_name);
      end if;
    end loop;
  end if;
end;
$$;

notify pgrst, 'reload schema';
