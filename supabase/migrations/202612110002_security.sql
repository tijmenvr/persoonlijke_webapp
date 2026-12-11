-- Additieve beveiliging; wijzigt of verwijdert geen persoonlijke records.
begin;
create or replace function public.apply_changes(changes jsonb) returns jsonb
language plpgsql security invoker set search_path=public,pg_temp as $$
declare c jsonb; k text; row_id uuid; operation_id uuid; inserted integer;
begin
 if auth.uid() is null then raise exception 'Log eerst in'; end if;
 if jsonb_typeof(changes) is distinct from 'array' or pg_column_size(changes)>10485760 or jsonb_array_length(changes)>20000 then raise exception 'Ongeldige wijzigingslijst'; end if;
 -- Serialiseert gelijktijdige transacties van hetzelfde account, inclusief retries.
 perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text,0));
 for c in select * from jsonb_array_elements(changes) loop
  if jsonb_typeof(c) is distinct from 'object' or not c ?& array['kind','id','opId','data'] or exists(select 1 from jsonb_object_keys(c) x where x not in ('kind','id','opId','data')) then raise exception 'Ongeldige wijziging'; end if;
  k:=c->>'kind'; row_id:=(c->>'id')::uuid; operation_id:=(c->>'opId')::uuid;
  if k is null or k not in ('goals','exercises','routines','workouts','workout_exercises','sets','books','subjects','deadlines','tasks','notes','body_weights') or row_id is null or operation_id is null or not c ? 'data' then raise exception 'Ongeldige wijziging'; end if;
  insert into public.sync_receipts(user_id,op_id) values(auth.uid(),operation_id) on conflict do nothing;
  get diagnostics inserted=row_count;
  if inserted=0 then continue; end if;
  if c->'data'='null'::jsonb then
   execute format('delete from public.%I where user_id=auth.uid() and id=$1',k) using row_id;
  else
   if not public.valid_progress_data(k,c->'data') or row_id<>(c->'data'->>'id')::uuid then raise exception 'Ongeldige gegevens voor %',k; end if;
   execute format('insert into public.%I(id,user_id,data) values($1,auth.uid(),$2) on conflict(user_id,id) do update set data=excluded.data',k) using row_id,c->'data';
  end if;
 end loop;
 -- Ook uitgestelde verwijzingen worden gecontroleerd voordat de RPC bevestigt.
 set constraints all immediate;
 return public.get_progress();
end $$;

-- Maak rechten expliciet, ook bij ruime Supabase-defaultprivileges.
do $acl$
declare t text;
begin
 foreach t in array array['goals','exercises','routines','workouts','workout_exercises','sets','books','subjects','deadlines','tasks','notes','body_weights'] loop
  execute format('revoke all on public.%I from public, anon, authenticated', t);
  execute format('grant select,insert,update,delete on public.%I to authenticated', t);
 end loop;
 revoke all on public.sync_receipts from public, anon, authenticated;
 grant select,insert on public.sync_receipts to authenticated;
end $acl$;
-- Alleen bedoelde RPCs zijn openbaar voor ingelogde gebruikers.
revoke all on function public.get_progress(), public.apply_changes(jsonb), public.valid_progress_data(text,jsonb), public.check_routine_references(), public.preserve_exercise_semantics(), public.check_completed_sets() from public, anon, authenticated;
grant execute on function public.get_progress(), public.apply_changes(jsonb), public.valid_progress_data(text,jsonb) to authenticated;
notify pgrst, 'reload schema';
commit;
