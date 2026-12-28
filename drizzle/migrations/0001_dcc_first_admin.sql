create or replace function public.dcc_bootstrap() returns void language plpgsql security definer set search_path=public as $$
begin
 if auth.uid() is null then raise exception 'Sign in required' using errcode='42501'; end if;
 perform pg_advisory_xact_lock(61091828);
 if not exists(select 1 from public.user_roles where role='admin') then
   insert into public.user_roles(user_id,role) values(auth.uid(),'admin') on conflict do nothing;
 end if;
end $$;
revoke execute on function public.dcc_bootstrap() from public,anon;
grant execute on function public.dcc_bootstrap() to authenticated;