-- Alleen de server-side Edge Function (service_role) mag de banktabellen lezen/schrijven.
do $g$
begin
 if exists (select 1 from pg_roles where rolname = 'service_role') then
  grant select, insert, update, delete on public.bank_states, public.bank_links to service_role;
 end if;
end $g$;
