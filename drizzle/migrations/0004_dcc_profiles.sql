create table public.profiles (
 user_id uuid primary key references auth.users(id) on delete cascade,
 display_name text not null default '' check(length(display_name)<=100), presentation_motion boolean not null default true
);
grant select,update on public.profiles to authenticated;grant all on public.profiles to service_role;
alter table public.profiles enable row level security;
create policy "Read own profile" on public.profiles for select to authenticated using(user_id=(select auth.uid()));
create policy "Update own profile" on public.profiles for update to authenticated using(user_id=(select auth.uid())) with check(user_id=(select auth.uid()));
create or replace function public.dcc_create_profile() returns trigger language plpgsql security definer set search_path=public as $$ begin insert into public.profiles(user_id,display_name) values(new.id,left(coalesce(new.raw_user_meta_data->>'full_name',''),100)) on conflict do nothing;return new;end $$;
create trigger dcc_create_profile after insert on auth.users for each row execute function public.dcc_create_profile();
insert into public.profiles(user_id,display_name) select id,left(coalesce(raw_user_meta_data->>'full_name',''),100) from auth.users on conflict do nothing;