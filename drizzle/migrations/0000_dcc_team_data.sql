create type public.app_role as enum ('admin', 'spv', 'asm', 'sm');
create table public.user_roles (
 id uuid primary key default gen_random_uuid(), user_id uuid references auth.users(id) on delete cascade not null,
 role public.app_role not null, unique(user_id,role)
);
grant select on public.user_roles to authenticated;
grant all on public.user_roles to service_role;
alter table public.user_roles enable row level security;
create or replace function public.has_role(_user_id uuid, _role public.app_role) returns boolean language sql stable security definer set search_path = public as $$ select exists(select 1 from public.user_roles where user_id=_user_id and role=_role) $$;
revoke execute on function public.has_role(uuid,public.app_role) from public, anon;
grant execute on function public.has_role(uuid,public.app_role) to authenticated,service_role;
create or replace function public.is_dcc_member() returns boolean language sql stable security definer set search_path = public as $$ select exists(select 1 from public.user_roles where user_id=(select auth.uid())) $$;
revoke execute on function public.is_dcc_member() from public,anon;
grant execute on function public.is_dcc_member() to authenticated,service_role;
create policy "Read own role or admin" on public.user_roles for select to authenticated using (user_id=(select auth.uid()) or (select public.has_role((select auth.uid()),'admin')));
create table public.dcc_sources (
 slot smallint primary key check(slot in(0,1,3)), path text not null,
 source_url text not null default '', source_name text not null, record_count integer not null check(record_count>=0),
 synced_at timestamptz not null default now(), synced_by uuid not null default auth.uid()
);
grant select,insert,update on public.dcc_sources to authenticated;
grant all on public.dcc_sources to service_role;
alter table public.dcc_sources enable row level security;
create policy "Members read sources" on public.dcc_sources for select to authenticated using ((select public.is_dcc_member()));
create policy "Admin inserts sources" on public.dcc_sources for insert to authenticated with check ((select public.has_role((select auth.uid()),'admin')));
create policy "Admin updates sources" on public.dcc_sources for update to authenticated using ((select public.has_role((select auth.uid()),'admin'))) with check ((select public.has_role((select auth.uid()),'admin')));
create table public.dcc_targets (
 id boolean primary key default true check(id),
 targets jsonb not null, scoped jsonb not null default '{}'::jsonb,
 adjustment numeric not null default 100 check(adjustment>0), source_url text not null default '', mode text not null default 'manual' check(mode in('manual','link')),
 updated_at timestamptz not null default now()
);
grant select,insert,update on public.dcc_targets to authenticated;
grant all on public.dcc_targets to service_role;
alter table public.dcc_targets enable row level security;
create policy "Members read targets" on public.dcc_targets for select to authenticated using ((select public.is_dcc_member()));
create policy "Admin inserts targets" on public.dcc_targets for insert to authenticated with check ((select public.has_role((select auth.uid()),'admin')));
create policy "Admin updates targets" on public.dcc_targets for update to authenticated using ((select public.has_role((select auth.uid()),'admin'))) with check ((select public.has_role((select auth.uid()),'admin')));
create table public.dcc_stock_inputs (
 code text primary key, bdp numeric not null default 0 check(bdp>=0), price numeric not null default 0 check(price>=0)
);
grant select,insert,update on public.dcc_stock_inputs to authenticated;
grant all on public.dcc_stock_inputs to service_role;
alter table public.dcc_stock_inputs enable row level security;
create policy "Members read stock input" on public.dcc_stock_inputs for select to authenticated using ((select public.is_dcc_member()));
create policy "Admin inserts stock input" on public.dcc_stock_inputs for insert to authenticated with check ((select public.has_role((select auth.uid()),'admin')));
create policy "Admin updates stock input" on public.dcc_stock_inputs for update to authenticated using ((select public.has_role((select auth.uid()),'admin'))) with check ((select public.has_role((select auth.uid()),'admin')));
create policy "DCC members read private source files" on storage.objects for select to authenticated using (bucket_id='dcc-sources' and (select public.is_dcc_member()));
create policy "DCC admin uploads source files" on storage.objects for insert to authenticated with check(bucket_id='dcc-sources' and (select public.has_role((select auth.uid()),'admin')));
create policy "DCC admin removes superseded files" on storage.objects for delete to authenticated using(bucket_id='dcc-sources' and (select public.has_role((select auth.uid()),'admin')));
create or replace function public.dcc_team() returns table(user_id uuid,email text,role public.app_role) language plpgsql stable security definer set search_path = public as $$
begin
 if not public.has_role(auth.uid(),'admin') then raise exception 'Admin only' using errcode='42501'; end if;
 return query select u.id,u.email::text,r.role from auth.users u left join public.user_roles r on r.user_id=u.id order by u.created_at,u.id;
end $$;
revoke execute on function public.dcc_team() from public,anon;
grant execute on function public.dcc_team() to authenticated;
create or replace function public.dcc_set_role(_user_id uuid,_role public.app_role) returns void language plpgsql security definer set search_path = public as $$
begin
 if not public.has_role(auth.uid(),'admin') then raise exception 'Admin only' using errcode='42501'; end if;
 if _role='admin' then raise exception 'Assign a management role instead' using errcode='42501'; end if;
 if public.has_role(_user_id,'admin') then raise exception 'Cannot change admin role' using errcode='42501'; end if;
 delete from public.user_roles where user_id=_user_id;
 insert into public.user_roles(user_id,role) values(_user_id,_role);
end $$;
revoke execute on function public.dcc_set_role(uuid,public.app_role) from public,anon;
grant execute on function public.dcc_set_role(uuid,public.app_role) to authenticated;