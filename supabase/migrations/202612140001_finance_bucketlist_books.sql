-- Additief: financiën, bucketlist en boeken (niet uitgelezen, omslag).
-- Bestaande records worden niet gewijzigd. Accountscheiding via RLS blijft gelijk.
begin;
-- Veiligheidscontrole: alleen doorgaan als dit het juiste project is met alle eerdere migraties.
-- Bij een fout wordt niets gewijzigd (alles zit in één transactie).
do $check$
declare missing text;
begin
 select string_agg(n, ', ') into missing from unnest(array[
  'public.goals','public.books','public.workouts','public.tasks','public.sync_receipts',
  'public.body_weights','public.ideas','app_private.deleted_training_records']) n
 where to_regclass(n) is null;
 if missing is not null then
  raise exception 'Verkeerd project of eerdere migraties ontbreken (%). Controleer de projectreferentie in de URL van de app. Er is niets gewijzigd.', missing;
 end if;
 if to_regprocedure('public.valid_progress_data(text,jsonb)') is null then
  raise exception 'Functie public.valid_progress_data ontbreekt: voer eerst 202612110003_sports_notes_ideas.sql uit. Er is niets gewijzigd.';
 end if;
 if to_regclass('public.transactions') is not null or to_regclass('public.destinations') is not null then
  raise exception 'Deze migratie is al uitgevoerd (transactions/destinations bestaan). Er is niets gewijzigd.';
 end if;
end $check$;
create or replace function public.valid_record(kind text, d jsonb)
returns boolean language plpgsql immutable set search_path=public,pg_temp as $$
begin
 if jsonb_typeof(d) is distinct from 'object' then return false; end if;
 if kind='books' then
  if d ? 'cover' and (jsonb_typeof(d->'cover') is distinct from 'string' or length(d->>'cover')>300000 or left(d->>'cover',11)<>'data:image/') then return false; end if;
  if d->>'status'='unfinished' then return public.valid_progress_data(kind,(d-'cover')||'{"status":"reading"}'::jsonb); end if;
  return public.valid_progress_data(kind,d-'cover');
 end if;
 if kind='transactions' then
  if (select count(*) from jsonb_object_keys(d))<>8 or not d ?& array['id','type','title','amount','category','date','repeat','ref'] then return false; end if;
  perform (d->>'id')::uuid; perform (d->>'date')::date;
  return jsonb_typeof(d->'id')='string' and d->>'type' in ('balance','income','expense')
   and jsonb_typeof(d->'title')='string' and length(trim(d->>'title')) between 1 and 200
   and jsonb_typeof(d->'amount')='number' and abs((d->>'amount')::numeric)<=100000000
   and jsonb_typeof(d->'category')='string' and length(trim(d->>'category')) between 1 and 60
   and jsonb_typeof(d->'date')='string' and d->>'date' ~ '^\d{4}-\d{2}-\d{2}$'
   and d->>'repeat' in ('none','weekly','monthly','quarterly','yearly')
   and (d->'ref'='null'::jsonb or (jsonb_typeof(d->'ref')='string' and length(d->>'ref')<=200));
 end if;
 if kind='destinations' then
  if (select count(*) from jsonb_object_keys(d))<>10 or not d ?& array['id','country','place','status','budget','note','photo','lat','lng','date'] then return false; end if;
  perform (d->>'id')::uuid;
  if d->'date'<>'null'::jsonb then
   if jsonb_typeof(d->'date')<>'string' or d->>'date' !~ '^\d{4}-\d{2}-\d{2}$' then return false; end if;
   perform (d->>'date')::date;
  end if;
  return jsonb_typeof(d->'id')='string'
   and jsonb_typeof(d->'country')='string' and length(trim(d->>'country')) between 1 and 200
   and jsonb_typeof(d->'place')='string' and length(d->>'place')<=200
   and d->>'status' in ('wish','planned','visited')
   and (d->'budget'='null'::jsonb or (jsonb_typeof(d->'budget')='number' and (d->>'budget')::numeric between 0 and 1000000))
   and jsonb_typeof(d->'note')='string' and length(d->>'note')<=50000
   and (d->'photo'='null'::jsonb or (jsonb_typeof(d->'photo')='string' and length(d->>'photo')<=400000 and left(d->>'photo',11)='data:image/'))
   and (d->'lat'='null'::jsonb or (jsonb_typeof(d->'lat')='number' and abs((d->>'lat')::numeric)<=90))
   and (d->'lng'='null'::jsonb or (jsonb_typeof(d->'lng')='number' and abs((d->>'lng')::numeric)<=180));
 end if;
 return public.valid_progress_data(kind,d);
exception when others then return false;
end $$;

alter table public.books drop constraint valid_data;
alter table public.books add constraint valid_data check(public.valid_record('books',data) and id=(data->>'id')::uuid);

create table public.transactions (
 id uuid not null, user_id uuid not null default auth.uid() references auth.users(id) on delete cascade, data jsonb not null,
 primary key(user_id,id), constraint valid_data check(public.valid_record('transactions',data) and id=(data->>'id')::uuid)
);
-- Een geïmporteerde regel (vingerafdruk) bestaat maximaal één keer per account.
create unique index transactions_import_ref on public.transactions(user_id,(data->>'ref')) where data->>'ref' is not null;
create table public.destinations (
 id uuid not null, user_id uuid not null default auth.uid() references auth.users(id) on delete cascade, data jsonb not null,
 primary key(user_id,id), constraint valid_data check(public.valid_record('destinations',data) and id=(data->>'id')::uuid)
);
alter table public.transactions enable row level security;
alter table public.destinations enable row level security;
create policy own_records on public.transactions for all to authenticated using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);
create policy own_records on public.destinations for all to authenticated using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);
revoke all on public.transactions,public.destinations from public,anon,authenticated;
grant select,insert,update,delete on public.transactions,public.destinations to authenticated;

create or replace function public.get_progress() returns jsonb language plpgsql stable security invoker set search_path=public,pg_temp as $$
declare result jsonb:='{}'; t text; items jsonb;
begin
 if auth.uid() is null then raise exception 'Log eerst in'; end if;
 foreach t in array array['goals','exercises','routines','workouts','workout_exercises','sets','books','subjects','deadlines','tasks','notes','body_weights','ideas','transactions','destinations'] loop
  execute format('select coalesce(jsonb_agg(data order by id),''[]''::jsonb) from public.%I where user_id=auth.uid()',t) into items;
  result:=result||jsonb_build_object(t,items);
 end loop;
 return result;
end $$;
create or replace function public.apply_changes(changes jsonb) returns jsonb
language plpgsql security invoker set search_path=public,pg_temp as $$
declare c jsonb; k text; row_id uuid; operation_id uuid; inserted integer;
begin
 if auth.uid() is null then raise exception 'Log eerst in'; end if;
 if jsonb_typeof(changes) is distinct from 'array' or pg_column_size(changes)>10485760 or jsonb_array_length(changes)>20000 then raise exception 'Ongeldige wijzigingslijst'; end if;
 -- Serialiseert gelijktijdige transacties van hetzelfde account, inclusief retries.
 perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text,0));
 -- Leg kinderen vast voordat de batch ze verwijdert. Dit blokkeert ook oude offline-upserts.
 insert into app_private.deleted_training_records(user_id,kind,id)
 select auth.uid(),'sets',s.id from public.sets s
 join public.workout_exercises e on e.user_id=s.user_id and e.id=s.workout_exercise_id
 where s.user_id=auth.uid() and exists(select 1 from jsonb_array_elements(changes) x where x->>'kind'='workouts' and x->'data'='null'::jsonb and x->>'id'=e.workout_id::text) on conflict do nothing;
 insert into app_private.deleted_training_records(user_id,kind,id)
 select auth.uid(),'workout_exercises',e.id from public.workout_exercises e where e.user_id=auth.uid()
 and exists(select 1 from jsonb_array_elements(changes) x where x->>'kind'='workouts' and x->'data'='null'::jsonb and x->>'id'=e.workout_id::text) on conflict do nothing;
 insert into app_private.deleted_training_records(user_id,kind,id)
 select auth.uid(),'workouts',(x->>'id')::uuid from jsonb_array_elements(changes) x where x->>'kind'='workouts' and x->'data'='null'::jsonb on conflict do nothing;
 insert into app_private.deleted_training_records(user_id,kind,id)
 select auth.uid(),'workout_exercises',(x->>'id')::uuid from jsonb_array_elements(changes) x where x->>'kind'='workout_exercises'
 and exists(select 1 from app_private.deleted_training_records t where t.user_id=auth.uid() and t.kind='workouts' and t.id::text=x->'data'->>'workoutId') on conflict do nothing;
 for c in select * from jsonb_array_elements(changes) loop
  if jsonb_typeof(c) is distinct from 'object' or not c ?& array['kind','id','opId','data'] or exists(select 1 from jsonb_object_keys(c) x where x not in ('kind','id','opId','data')) then raise exception 'Ongeldige wijziging'; end if;
  k:=c->>'kind'; row_id:=(c->>'id')::uuid; operation_id:=(c->>'opId')::uuid;
  if k is null or k not in ('goals','exercises','routines','workouts','workout_exercises','sets','books','subjects','deadlines','tasks','notes','body_weights','ideas','transactions','destinations') or row_id is null or operation_id is null or not c ? 'data' then raise exception 'Ongeldige wijziging'; end if;
  insert into public.sync_receipts(user_id,op_id) values(auth.uid(),operation_id) on conflict do nothing;
  get diagnostics inserted=row_count;
  if inserted=0 then continue; end if;
  if c->'data'<>'null'::jsonb and (
   exists(select 1 from app_private.deleted_training_records t where t.user_id=auth.uid() and t.kind=k and t.id=row_id)
   or (k='sets' and exists(select 1 from app_private.deleted_training_records t where t.user_id=auth.uid() and t.kind='workout_exercises' and t.id::text=c->'data'->>'workoutExerciseId'))
  ) then continue; end if;
  -- Dubbele import (zelfde vingerafdruk, ander id) wordt overgeslagen in plaats van de batch te blokkeren.
  if k='transactions' and c->'data'->>'ref' is not null and exists(select 1 from public.transactions t where t.user_id=auth.uid() and t.id<>row_id and t.data->>'ref'=c->'data'->>'ref') then continue; end if;
  if c->'data'='null'::jsonb then
   execute format('delete from public.%I where user_id=auth.uid() and id=$1',k) using row_id;
  else
   if not public.valid_record(k,c->'data') or row_id<>(c->'data'->>'id')::uuid then raise exception 'Ongeldige gegevens voor %',k; end if;
   execute format('insert into public.%I(id,user_id,data) values($1,auth.uid(),$2) on conflict(user_id,id) do update set data=excluded.data',k) using row_id,c->'data';
  end if;
 end loop;
 -- Ook uitgestelde verwijzingen worden gecontroleerd voordat de RPC bevestigt.
 set constraints all immediate;
 return public.get_progress();
end $$;
revoke all on function public.get_progress(),public.apply_changes(jsonb),public.valid_record(text,jsonb) from public,anon,authenticated;
grant execute on function public.get_progress(),public.apply_changes(jsonb),public.valid_record(text,jsonb) to authenticated;
notify pgrst,'reload schema';
commit;
