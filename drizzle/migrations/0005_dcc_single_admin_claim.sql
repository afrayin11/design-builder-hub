create table public.dcc_admin_claim (id boolean primary key default true check(id), user_id uuid not null, claimed_at timestamptz not null default now());
grant all on public.dcc_admin_claim to service_role;
alter table public.dcc_admin_claim enable row level security;
insert into public.dcc_admin_claim(user_id) select user_id from public.user_roles where role='admin' order by id limit 1;
create or replace function public.dcc_bootstrap() returns void language plpgsql security definer set search_path=public as $$
begin
 if auth.uid() is null then raise exception 'Sign in required' using errcode='42501';end if;
 perform pg_advisory_xact_lock(61091828);
 if not exists(select 1 from public.dcc_admin_claim where id=true) then
  insert into public.dcc_admin_claim(user_id) values(auth.uid());
  insert into public.user_roles(user_id,role) values(auth.uid(),'admin') on conflict do nothing;
 end if;
end $$;
create or replace function public.dcc_validate_targets() returns trigger language plpgsql set search_path=public as $$
declare g jsonb;r jsonb;kv record;
begin
 if new.targets is null or new.scoped is null or jsonb_typeof(new.targets)<>'array' or jsonb_array_length(new.targets)<>12 or jsonb_typeof(new.scoped)<>'object' then raise exception 'Invalid target structure';end if;
 for kv in select key,value from jsonb_each(new.scoped) loop
  if kv.key not in('NANANG','NOVITA','NKA SOS','BACHTIAR','EDY','KANTOR','OTHERS') or jsonb_typeof(kv.value)<>'array' or jsonb_array_length(kv.value)<>12 then raise exception 'Invalid salesman target';end if;
 end loop;
 for g in select new.targets union all select value from jsonb_each(new.scoped) loop
  for r in select value from jsonb_array_elements(g) loop
   if not(r ?& array['rtd','rts']) or jsonb_typeof(r->'rtd') is distinct from 'number' or jsonb_typeof(r->'rts') is distinct from 'number' or (r->>'rtd')::numeric<0 or (r->>'rts')::numeric<0 then raise exception 'Targets must be non-negative Rupiah';end if;
  end loop;
 end loop;
 return new;
end $$;