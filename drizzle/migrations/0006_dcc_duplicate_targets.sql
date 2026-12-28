create or replace function public.dcc_reject_identical_targets() returns trigger language plpgsql set search_path=public as $$
begin
 if new.version is distinct from old.version and new.targets=old.targets and new.scoped=old.scoped and new.adjustment=old.adjustment and new.mode=old.mode and new.source_url=old.source_url then
  raise exception 'Identical targets are already saved. No changes made.';
 end if;
 return new;
end $$;
create trigger dcc_reject_identical_targets before update on public.dcc_targets for each row execute function public.dcc_reject_identical_targets();
create or replace function public.dcc_fail_sync(_id uuid,_message text) returns void language plpgsql security definer set search_path=public as $$
begin
 if not public.can_edit_dcc() then raise exception 'Not authorized' using errcode='42501';end if;
 update public.dcc_sync_logs set result=case when _message like 'Identical targets%' then 'duplicate' when _message like 'Targets changed%' then 'conflict' else 'failed' end,message=left(_message,500),finished_at=now() where id=_id and actor_id=auth.uid() and result='pending';
end $$;