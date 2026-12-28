create or replace function public.can_edit_dcc() returns boolean language sql stable security definer set search_path=public as $$ select public.has_role(auth.uid(),'admin') or public.has_role(auth.uid(),'sm') $$;
revoke execute on function public.can_edit_dcc() from public,anon;
grant execute on function public.can_edit_dcc() to authenticated,service_role;
revoke insert,update on public.dcc_sources,public.dcc_targets,public.dcc_stock_inputs from authenticated;
alter table public.dcc_targets add column version integer not null default 1;
create table public.dcc_sync_logs (
 id uuid primary key default gen_random_uuid(), actor_id uuid not null default auth.uid(), actor_email text not null,
 started_at timestamptz not null default now(), finished_at timestamptz,
 slot smallint not null check(slot in(0,1,2,3)), source_url text not null default '', source_name text not null,
 result text not null default 'pending' check(result in('pending','success','failed','duplicate','conflict')),
 record_count integer not null default 0 check(record_count>=0), message text not null default '',
 expected_import uuid, fingerprint text
);
create index dcc_sync_logs_actor on public.dcc_sync_logs(actor_id,started_at desc);
create index dcc_sync_logs_recent on public.dcc_sync_logs(started_at desc,id);
create unique index dcc_sync_success_hash on public.dcc_sync_logs(slot,fingerprint) where result='success' and fingerprint is not null;
grant select on public.dcc_sync_logs to authenticated; grant all on public.dcc_sync_logs to service_role;
alter table public.dcc_sync_logs enable row level security;
create policy "Members read audit" on public.dcc_sync_logs for select to authenticated using((select public.is_dcc_member()));
create table public.dcc_import_chunks (
 import_id uuid not null references public.dcc_sync_logs(id), chunk_no integer not null check(chunk_no>=0),
 rows jsonb not null check(jsonb_typeof(rows)='array'), primary key(import_id,chunk_no)
);
grant select on public.dcc_import_chunks to authenticated; grant all on public.dcc_import_chunks to service_role;
alter table public.dcc_import_chunks enable row level security;
create policy "Members read successful imports" on public.dcc_import_chunks for select to authenticated using((select public.is_dcc_member()) and import_id in (select id from public.dcc_sync_logs where result='success'));
alter table public.dcc_sources add column import_id uuid references public.dcc_sync_logs(id);
create index dcc_sources_import on public.dcc_sources(import_id);
create table public.dcc_target_history (
 id uuid primary key default gen_random_uuid(), version integer not null, actor_id uuid not null default auth.uid(), actor_email text not null,
 changed_at timestamptz not null default now(), reason text not null, previous_value jsonb, new_value jsonb not null
);
create index dcc_target_history_recent on public.dcc_target_history(changed_at desc,id);
create index dcc_target_history_actor on public.dcc_target_history(actor_id,changed_at desc);
grant select on public.dcc_target_history to authenticated; grant all on public.dcc_target_history to service_role;
alter table public.dcc_target_history enable row level security;
create policy "Members read target history" on public.dcc_target_history for select to authenticated using((select public.is_dcc_member()));
create or replace function public.dcc_begin_sync(_slot smallint,_url text,_name text,_expected uuid) returns uuid language plpgsql security definer set search_path=public as $$
declare i uuid;
begin
 if not public.can_edit_dcc() then raise exception 'Only System Admin and Sales Manager can Sync' using errcode='42501'; end if;
 if length(_name)>255 or length(_url)>2048 then raise exception 'Source details too long'; end if;
 insert into public.dcc_sync_logs(actor_email,slot,source_url,source_name,expected_import) values(coalesce(auth.jwt()->>'email',''),_slot,_url,_name,_expected) returning id into i;
 return i;
end $$;
revoke execute on function public.dcc_begin_sync(smallint,text,text,uuid) from public,anon;
grant execute on function public.dcc_begin_sync(smallint,text,text,uuid) to authenticated;
create or replace function public.dcc_stage_chunk(_id uuid,_no integer,_rows jsonb) returns void language plpgsql security definer set search_path=public as $$
declare r jsonb; sl smallint;
begin
 if not public.can_edit_dcc() then raise exception 'Not authorized' using errcode='42501'; end if;
 select slot into sl from public.dcc_sync_logs where id=_id and actor_id=auth.uid() and result='pending' for update;
 if sl is null or sl=2 then raise exception 'Import not writable'; end if;
 if jsonb_typeof(_rows)<>'array' or jsonb_array_length(_rows)>500 or jsonb_array_length(_rows)=0 then raise exception 'Invalid batch'; end if;
 for r in select value from jsonb_array_elements(_rows) loop
  if sl=3 then
   if jsonb_typeof(r->'code')<>'string' or coalesce(r->>'code','')='' or jsonb_typeof(r->'name')<>'string' or coalesce(r->>'name','')='' or jsonb_typeof(r->'ctn')<>'number' or (r->>'ctn')::numeric<0 or jsonb_typeof(r->'value')<>'number' or (r->>'value')::numeric<0 or (r->>'macro') not in('RTD','RTS') then raise exception 'Invalid stock row'; end if;
  else
   if not (r ?& array['y','m','d','sales','amt','ctn','rts','ch']) or jsonb_typeof(r->'y')<>'number' or (r->>'y')::integer not between 1900 and 2200 or (r->>'m')::integer not between 1 and 12 or (r->>'d')::integer not between 1 and 31 or (r->>'sales') not in('NANANG','NOVITA','NKA SOS','BACHTIAR','EDY','KANTOR','OTHERS') or (r->>'ch') not in('NKA','MT','GT','Horeca') or jsonb_typeof(r->'amt')<>'number' or jsonb_typeof(r->'ctn')<>'number' or jsonb_typeof(r->'rts')<>'boolean' then raise exception 'Invalid sales row'; end if;
  end if;
 end loop;
 insert into public.dcc_import_chunks(import_id,chunk_no,rows) values(_id,_no,_rows);
 update public.dcc_sync_logs set record_count=record_count+jsonb_array_length(_rows) where id=_id;
end $$;
revoke execute on function public.dcc_stage_chunk(uuid,integer,jsonb) from public,anon;
grant execute on function public.dcc_stage_chunk(uuid,integer,jsonb) to authenticated;
create or replace function public.dcc_fail_sync(_id uuid,_message text) returns void language plpgsql security definer set search_path=public as $$
begin
 if not public.can_edit_dcc() then raise exception 'Not authorized' using errcode='42501'; end if;
 update public.dcc_sync_logs set result='failed',message=left(_message,500),finished_at=now() where id=_id and actor_id=auth.uid() and result='pending';
end $$;
revoke execute on function public.dcc_fail_sync(uuid,text) from public,anon;
grant execute on function public.dcc_fail_sync(uuid,text) to authenticated;
create or replace function public.dcc_finish_sync(_id uuid,_count integer) returns text language plpgsql security definer set search_path=public as $$
declare op public.dcc_sync_logs; cur uuid; fp text; n integer; mx integer;
begin
 if not public.can_edit_dcc() then raise exception 'Not authorized' using errcode='42501'; end if;
 select * into op from public.dcc_sync_logs where id=_id and actor_id=auth.uid() and result='pending' for update;
 if not found or op.slot=2 then raise exception 'Import not pending'; end if;
 if _count<=0 or op.record_count<>_count then raise exception 'Incomplete import'; end if;
 select count(*),max(chunk_no) into n,mx from public.dcc_import_chunks where import_id=_id;
 if n<>mx+1 then raise exception 'Missing batch'; end if;
 perform pg_advisory_xact_lock(61091830+op.slot);
 select import_id into cur from public.dcc_sources where slot=op.slot;
 if cur is distinct from op.expected_import then
  update public.dcc_sync_logs set result='conflict',message='Data changed since import was confirmed',finished_at=now() where id=_id; return 'conflict';
 end if;
 select md5(string_agg(md5(rows::text),'|' order by chunk_no)) into fp from public.dcc_import_chunks where import_id=_id;
 if exists(select 1 from public.dcc_sync_logs where slot=op.slot and result='success' and fingerprint=fp) then
  update public.dcc_sync_logs set result='duplicate',fingerprint=fp,message='Identical data already imported',finished_at=now() where id=_id; return 'duplicate';
 end if;
 if op.slot=3 and exists(select 1 from public.dcc_import_chunks c cross join lateral jsonb_array_elements(c.rows) r where c.import_id=_id group by r->>'code' having count(*)>1) then raise exception 'Duplicate stock product codes'; end if;
 update public.dcc_sync_logs set result='success',fingerprint=fp,finished_at=now() where id=_id;
 insert into public.dcc_sources(slot,path,source_name,source_url,record_count,synced_at,synced_by,import_id) values(op.slot,_id::text,op.source_name,op.source_url,_count,now(),auth.uid(),_id)
 on conflict(slot) do update set path=excluded.path,source_name=excluded.source_name,source_url=excluded.source_url,record_count=excluded.record_count,synced_at=excluded.synced_at,synced_by=excluded.synced_by,import_id=excluded.import_id;
 return 'success';
end $$;
revoke execute on function public.dcc_finish_sync(uuid,integer) from public,anon;
grant execute on function public.dcc_finish_sync(uuid,integer) to authenticated;
create or replace function public.dcc_save_targets(_payload jsonb,_expected integer,_reason text,_sync uuid default null) returns integer language plpgsql security definer set search_path=public as $$
declare old public.dcc_targets; nxt integer; g jsonb; kv record; r jsonb;
begin
 if not public.can_edit_dcc() then raise exception 'Only System Admin and Sales Manager can manage targets' using errcode='42501'; end if;
 if length(trim(_reason))<5 or length(_reason)>1000 then raise exception 'A reason of at least 5 characters is required'; end if;
 if jsonb_typeof(_payload->'targets')<>'array' or jsonb_array_length(_payload->'targets')<>12 or jsonb_typeof(_payload->'scoped')<>'object' or (_payload->>'mode') not in('link','manual') or coalesce((_payload->>'adjustment')::numeric,0)<=0 then raise exception 'Invalid target payload'; end if;
 for kv in select key,value from jsonb_each(_payload->'scoped') loop
  if kv.key not in('NANANG','NOVITA','NKA SOS','BACHTIAR','EDY','KANTOR','OTHERS') or jsonb_typeof(kv.value)<>'array' or jsonb_array_length(kv.value)<>12 then raise exception 'Invalid salesman target'; end if;
 end loop;
 for g in select _payload->'targets' union all select value from jsonb_each(_payload->'scoped') loop
  for r in select value from jsonb_array_elements(g) loop
   if not(r ?& array['rtd','rts']) or jsonb_typeof(r->'rtd')<>'number' or jsonb_typeof(r->'rts')<>'number' or (r->>'rtd')::numeric<0 or (r->>'rts')::numeric<0 then raise exception 'Targets must be non-negative Rupiah'; end if;
  end loop;
 end loop;
 perform pg_advisory_xact_lock(61091840);
 select * into old from public.dcc_targets where id=true for update;
 if coalesce(old.version,0)<>_expected then raise exception 'Targets changed by another user. Reload before saving.' using errcode='40001'; end if;
 nxt=coalesce(old.version,0)+1;
 if _sync is not null and not exists(select 1 from public.dcc_sync_logs where id=_sync and actor_id=auth.uid() and slot=2 and result='pending') then raise exception 'Invalid target Sync'; end if;
 insert into public.dcc_targets(id,targets,scoped,adjustment,source_url,mode,updated_at,version) values(true,_payload->'targets',_payload->'scoped',(_payload->>'adjustment')::numeric,coalesce(_payload->>'source_url',''),_payload->>'mode',now(),nxt)
 on conflict(id) do update set targets=excluded.targets,scoped=excluded.scoped,adjustment=excluded.adjustment,source_url=excluded.source_url,mode=excluded.mode,updated_at=excluded.updated_at,version=excluded.version;
 insert into public.dcc_target_history(version,actor_email,reason,previous_value,new_value) values(nxt,coalesce(auth.jwt()->>'email',''),trim(_reason),case when old.id is null then null else jsonb_build_object('targets',old.targets,'scoped',old.scoped,'adjustment',old.adjustment,'mode',old.mode,'source_url',old.source_url) end,_payload);
 if _sync is not null then update public.dcc_sync_logs set result='success',record_count=jsonb_object_length(_payload->'scoped'),finished_at=now() where id=_sync; end if;
 return nxt;
end $$;
revoke execute on function public.dcc_save_targets(jsonb,integer,text,uuid) from public,anon;
grant execute on function public.dcc_save_targets(jsonb,integer,text,uuid) to authenticated;
create or replace function public.dcc_save_stock_input(_code text,_field text,_value numeric) returns void language plpgsql security definer set search_path=public as $$
begin
 if not public.can_edit_dcc() then raise exception 'Not authorized' using errcode='42501'; end if;
 if length(trim(_code))=0 or _field not in('bdp','price') or _value is null or _value<0 then raise exception 'Invalid stock input'; end if;
 insert into public.dcc_stock_inputs(code,bdp,price) values(_code,case when _field='bdp' then _value else 0 end,case when _field='price' then _value else 0 end)
 on conflict(code) do update set bdp=case when _field='bdp' then _value else dcc_stock_inputs.bdp end,price=case when _field='price' then _value else dcc_stock_inputs.price end;
end $$;
revoke execute on function public.dcc_save_stock_input(text,text,numeric) from public,anon;
grant execute on function public.dcc_save_stock_input(text,text,numeric) to authenticated;