create or replace function public.dcc_validate_chunk() returns trigger language plpgsql set search_path=public as $$
declare sl smallint; r jsonb;
begin
 select slot into sl from public.dcc_sync_logs where id=new.import_id;
 for r in select value from jsonb_array_elements(new.rows) loop
  if sl=3 then
   if not(r ?& array['code','name','group','pack','ctn','pcs','value','price','nonSale','cat','macro']) or jsonb_typeof(r->'code')<>'string' or length(trim(r->>'code'))=0 or jsonb_typeof(r->'name')<>'string' or length(trim(r->>'name'))=0 or jsonb_typeof(r->'ctn')<>'number' or jsonb_typeof(r->'pcs')<>'number' or jsonb_typeof(r->'value')<>'number' or jsonb_typeof(r->'price')<>'number' or (r->>'ctn')::numeric<0 or (r->>'pcs')::numeric<0 or (r->>'value')::numeric<0 or (r->>'price')::numeric<0 or jsonb_typeof(r->'nonSale')<>'boolean' or (r->>'macro') not in('RTD','RTS') then raise exception 'Invalid stock fields'; end if;
  else
   if not(r ?& array['y','m','d','ch','sales','cust','sku','brand','cat','rts','amt','ctn','code','sale']) or jsonb_typeof(r->'m')<>'number' or jsonb_typeof(r->'d')<>'number' or jsonb_typeof(r->'sales')<>'string' or jsonb_typeof(r->'ch')<>'string' or jsonb_typeof(r->'amt')<>'number' or jsonb_typeof(r->'ctn')<>'number' or jsonb_typeof(r->'sale')<>'boolean' or (r->>'y')::numeric<>trunc((r->>'y')::numeric) or (r->>'m')::numeric<>trunc((r->>'m')::numeric) or (r->>'d')::numeric<>trunc((r->>'d')::numeric) then raise exception 'Invalid sales fields'; end if;
   if (r->>'d')::integer>extract(day from (make_date((r->>'y')::integer,(r->>'m')::integer,1)+interval '1 month - 1 day')) then raise exception 'Invalid transaction date'; end if;
  end if;
 end loop;
 return new;
end $$;
create trigger dcc_validate_chunk before insert on public.dcc_import_chunks for each row execute function public.dcc_validate_chunk();
create or replace function public.dcc_validate_targets() returns trigger language plpgsql set search_path=public as $$
begin
 if new.targets is null or new.scoped is null or jsonb_typeof(new.targets)<>'array' or jsonb_array_length(new.targets)<>12 or jsonb_typeof(new.scoped)<>'object' then raise exception 'Invalid target structure'; end if;
 return new;
end $$;
create trigger dcc_validate_targets before insert or update on public.dcc_targets for each row execute function public.dcc_validate_targets();
create or replace function public.jsonb_object_length(j jsonb) returns integer language sql immutable set search_path=public as $$ select count(*)::integer from jsonb_object_keys(j) $$;
alter table public.dcc_targets add column approved_at timestamptz, add column approved_by uuid;
create table public.dcc_target_approvals(id uuid primary key default gen_random_uuid(),version integer not null,actor_id uuid not null default auth.uid(),actor_email text not null,approved_at timestamptz not null default now());
create index dcc_target_approvals_actor on public.dcc_target_approvals(actor_id);
grant select on public.dcc_target_approvals to authenticated; grant all on public.dcc_target_approvals to service_role;
alter table public.dcc_target_approvals enable row level security;
create policy "Members read target approvals" on public.dcc_target_approvals for select to authenticated using((select public.is_dcc_member()));
create or replace function public.dcc_clear_approval() returns trigger language plpgsql set search_path=public as $$ begin if new.version is distinct from old.version then new.approved_at=null;new.approved_by=null;end if;return new;end $$;
create trigger dcc_clear_approval before update on public.dcc_targets for each row execute function public.dcc_clear_approval();
create or replace function public.dcc_approve_targets(_version integer) returns void language plpgsql security definer set search_path=public as $$
begin
 if not public.has_role(auth.uid(),'admin') then raise exception 'Only System Admin can approve targets' using errcode='42501';end if;
 perform pg_advisory_xact_lock(61091840);
 update public.dcc_targets set approved_by=auth.uid(),approved_at=now() where id=true and version=_version and approved_at is null;
 if not found then raise exception 'Targets changed or already approved';end if;
 insert into public.dcc_target_approvals(version,actor_email) values(_version,coalesce(auth.jwt()->>'email',''));
end $$;
revoke execute on function public.dcc_approve_targets(integer) from public,anon;
grant execute on function public.dcc_approve_targets(integer) to authenticated;