-- Installatie voor een LEEG persoonlijk Supabase-project.
-- Gegenereerd met node scripts/prepare-supabase.mjs; bronmigraties blijven leidend.
-- Open de SQL Editor van euvhgdeagojnwoyhtbts en voer dit hele bestand uit.
-- Alles is één transactie: bij een fout worden geen gedeeltelijke tabellen aangelegd.
-- Bestaande tabellen worden niet verwijderd of overschreven.
begin;
do $check$
begin
 if to_regclass('public.goals') is not null then
  raise exception 'Basistabellen bestaan al. Stop: voer setup.sql niet opnieuw uit. Voer alleen nog niet toegepaste migraties in volgorde uit (zie README), tot en met 202612160001_finance_school_extras.sql. Bestaat alles al, voer NOTIFY pgrst, ''reload schema''; uit.';
 end if;
end $check$;

-- Bron: supabase/migrations/202612100001_initial.sql
-- Additieve eerste migratie. Uitvoeren in een leeg Supabase-project.

create or replace function public.valid_progress_data(kind text, d jsonb)
returns boolean language plpgsql immutable set search_path = public, pg_temp as $$
declare k text; v jsonb; required text[]; allowed text[]; n numeric;
begin
 if jsonb_typeof(d) <> 'object' or d->>'id' is null then return false; end if;
 perform (d->>'id')::uuid;
 required := case kind
 when 'goals' then array['id','title','period','date','target','count','done']
 when 'exercises' then array['id','name','type','weightMode','custom']
 when 'routines' then array['id','name','items']
 when 'workouts' then array['id','name','startedAt','endedAt','routineId']
 when 'workout_exercises' then array['id','workoutId','exerciseId','position']
 when 'sets' then array['id','workoutExerciseId','position','weight','reps','seconds','done']
 when 'books' then array['id','title','author','pages','page','note','status','readDate']
 when 'subjects' then array['id','name','archived']
 when 'deadlines' then array['id','subjectId','title','date','time','done']
 when 'tasks' then array['id','subjectId','title','done','deadlineId']
 when 'notes' then array['id','subjectId','title','text','updatedAt'] end;
 if required is null or not d ?& required then return false; end if;
 for k in select jsonb_object_keys(d) loop if not k=any(required) then return false; end if; end loop;
 for k,v in select * from jsonb_each(d) loop
  if k in ('done','archived','custom') and jsonb_typeof(v)<>'boolean' then return false; end if;
  if k in ('title','name','author','note','text','period','type','weightMode','status') and jsonb_typeof(v)<>'string' then return false; end if;
  if k in ('name','title') and (length(v#>>'{}')>200 or (kind<>'notes' and length(trim(v#>>'{}'))=0)) then return false; end if;
  if k in ('note','text') and length(v#>>'{}')>50000 then return false; end if;
  if k='text' and length(v#>>'{}')=0 then return false; end if;
  if k='author' and length(v#>>'{}')>200 then return false; end if;
  if k in ('workoutId','workoutExerciseId','exerciseId','subjectId','deadlineId','routineId') then
   if v='null'::jsonb then if k not in ('deadlineId','routineId') then return false; end if;
   else if jsonb_typeof(v)<>'string' then return false; end if; perform (v#>>'{}')::uuid; end if;
  end if;
  if k in ('position','target','count','weight','reps','seconds','pages','page') then
   if v='null'::jsonb then if k not in ('target','weight','reps','seconds','pages') then return false; end if;
   else
    if jsonb_typeof(v)<>'number' then return false; end if;
    n:=(v#>>'{}')::numeric;
    if n<0 or n>1000000 or (k not in ('weight','position') and n<>trunc(n)) or (k in ('target','pages') and n<1) then return false; end if;
   end if;
  end if;
  if k in ('date','readDate') then
   if v='null'::jsonb then if k<>'readDate' then return false; end if;
   else if jsonb_typeof(v)<>'string' or (v#>>'{}') !~ '^\d{4}-\d{2}-\d{2}$' then return false; end if; perform (v#>>'{}')::date; end if;
  end if;
  if k in ('startedAt','endedAt','updatedAt') then
   if v='null'::jsonb then if k<>'endedAt' then return false; end if;
   else if jsonb_typeof(v)<>'string' or (v#>>'{}') !~ '^\d{4}-\d{2}-\d{2}T.*Z$' then return false; end if; perform (v#>>'{}')::timestamptz; end if;
  end if;
  if k='time' and v<>'null'::jsonb and (jsonb_typeof(v)<>'string' or (v#>>'{}') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$') then return false; end if;
 end loop;
 if kind='goals' then
  if d->>'period' not in ('day','week','month','year') then return false; end if;
  if d->>'date' <> to_char(date_trunc(d->>'period',(d->>'date')::date::timestamp),'YYYY-MM-DD') then return false; end if;
 end if;
 if kind='exercises' and (d->>'type' not in ('weight_reps','reps','bodyweight','time','weight_time') or d->>'weightMode' not in ('total','per_hand','extra')) then return false; end if;
 if kind='workouts' and d->>'endedAt' is not null and (d->>'endedAt')::timestamptz < (d->>'startedAt')::timestamptz then return false; end if;
 if kind='books' and (d->>'status' not in ('wish','reading','read') or (d->>'pages' is not null and (d->>'page')::numeric>(d->>'pages')::numeric) or (d->>'status'='read' and d->>'readDate' is null)) then return false; end if;
 if kind='routines' then
  if jsonb_typeof(d->'items')<>'array' or jsonb_array_length(d->'items')>100 then return false; end if;
  for v in select * from jsonb_array_elements(d->'items') loop
   if jsonb_typeof(v)<>'object' or not v ?& array['exerciseId','sets'] or (select count(*) from jsonb_object_keys(v))<>2 then return false; end if;
   perform (v->>'exerciseId')::uuid;
   if v->>'exerciseId' is null or jsonb_typeof(v->'sets')<>'number' or (v->>'sets')::numeric<1 or (v->>'sets')::numeric>100 or (v->>'sets')::numeric<>trunc((v->>'sets')::numeric) then return false; end if;
  end loop;
 end if;
 return true;
exception when others then return false;
end $$;

-- Iedere recordsoort heeft een eigen tabel. JSON-data wordt aan de grens volledig
-- gevalideerd; gegenereerde relatiekolommen krijgen gewone PostgreSQL foreign keys.
do $$
declare t text;
begin
 foreach t in array array['goals','exercises','routines','workouts','workout_exercises','sets','books','subjects','deadlines','tasks','notes'] loop
  execute format('create table public.%I (
   id uuid not null, user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
   data jsonb not null,
   primary key (user_id,id),
   constraint valid_data check (public.valid_progress_data(%L,data) and id=(data->>''id'')::uuid)
  )',t,t);
  execute format('alter table public.%I enable row level security',t);
  execute format('create policy own_records on public.%I for all to authenticated using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id)',t);
  execute format('grant select,insert,update,delete on public.%I to authenticated',t);
 end loop;
end $$;

alter table public.workouts add column routine_id uuid generated always as ((data->>'routineId')::uuid) stored,
 add foreign key (user_id,routine_id) references public.routines(user_id,id) deferrable initially deferred;
create unique index one_active_workout on public.workouts(user_id) where data->>'endedAt' is null;
alter table public.workout_exercises
 add column workout_id uuid generated always as ((data->>'workoutId')::uuid) stored,
 add column exercise_id uuid generated always as ((data->>'exerciseId')::uuid) stored,
 add foreign key (user_id,workout_id) references public.workouts(user_id,id) deferrable initially deferred,
 add foreign key (user_id,exercise_id) references public.exercises(user_id,id) deferrable initially deferred;
alter table public.sets add column workout_exercise_id uuid generated always as ((data->>'workoutExerciseId')::uuid) stored,
 add foreign key (user_id,workout_exercise_id) references public.workout_exercises(user_id,id) deferrable initially deferred;
alter table public.deadlines add column subject_id uuid generated always as ((data->>'subjectId')::uuid) stored,
 add unique (user_id,subject_id,id),
 add foreign key (user_id,subject_id) references public.subjects(user_id,id) deferrable initially deferred;
alter table public.tasks
 add column subject_id uuid generated always as ((data->>'subjectId')::uuid) stored,
 add column deadline_id uuid generated always as ((data->>'deadlineId')::uuid) stored,
 add foreign key (user_id,subject_id) references public.subjects(user_id,id) deferrable initially deferred,
 add foreign key (user_id,subject_id,deadline_id) references public.deadlines(user_id,subject_id,id) deferrable initially deferred;
alter table public.notes add column subject_id uuid generated always as ((data->>'subjectId')::uuid) stored,
 add foreign key (user_id,subject_id) references public.subjects(user_id,id) deferrable initially deferred;
create index on public.sets(user_id,workout_exercise_id);
create index on public.workout_exercises(user_id,workout_id);
create index on public.tasks(user_id,subject_id);
create index on public.notes(user_id,subject_id);

create or replace function public.check_routine_references() returns trigger
language plpgsql set search_path=public,pg_temp as $$
begin
 if exists(select 1 from public.routines r cross join lateral jsonb_array_elements(r.data->'items') i
  where r.user_id=auth.uid() and not exists(select 1 from public.exercises e where e.user_id=r.user_id and e.id=(i->>'exerciseId')::uuid)) then
  raise exception 'Routine verwijst naar onbekende oefening';
 end if;
 return null;
end $$;
create constraint trigger routine_references after insert or update on public.routines deferrable initially deferred for each row execute function public.check_routine_references();
create constraint trigger exercise_references after delete on public.exercises deferrable initially deferred for each row execute function public.check_routine_references();

-- Een nieuwe naam behoudt de geschiedenis; een ander type/gewichtbegrip krijgt een nieuw ID.
create or replace function public.preserve_exercise_semantics() returns trigger
language plpgsql set search_path=public,pg_temp as $$
begin
 if new.data->>'type' is distinct from old.data->>'type' or new.data->>'weightMode' is distinct from old.data->>'weightMode' then
  raise exception 'Maak een nieuwe oefening voor een ander registratietype of gewichtbegrip';
 end if;
 return new;
end $$;
create trigger preserve_exercise_semantics before update on public.exercises for each row execute function public.preserve_exercise_semantics();

create or replace function public.check_completed_sets() returns trigger
language plpgsql set search_path=public,pg_temp as $$
begin
 if exists(
  select 1 from public.sets s
  join public.workout_exercises we on we.user_id=s.user_id and we.id=s.workout_exercise_id
  join public.exercises e on e.user_id=we.user_id and e.id=we.exercise_id
  where s.user_id=auth.uid() and (s.data->>'done')::boolean and (
   (e.data->>'type' in ('weight_reps','bodyweight','weight_time') and s.data->>'weight' is null)
   or (e.data->>'type' in ('weight_reps','bodyweight','reps') and coalesce((s.data->>'reps')::numeric,0)<1)
   or (e.data->>'type' in ('time','weight_time') and coalesce((s.data->>'seconds')::numeric,0)<1)
  )
 ) then raise exception 'Een afgeronde set mist een geldige prestatie'; end if;
 return null;
end $$;
create constraint trigger valid_completed_sets after insert or update on public.sets deferrable initially deferred for each row execute function public.check_completed_sets();
create constraint trigger valid_swapped_sets after update on public.workout_exercises deferrable initially deferred for each row execute function public.check_completed_sets();

create table public.sync_receipts (
 user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 op_id uuid not null, created_at timestamptz not null default now(), primary key(user_id,op_id)
);
alter table public.sync_receipts enable row level security;
create policy own_receipts on public.sync_receipts for all to authenticated using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);
grant select,insert on public.sync_receipts to authenticated;

create or replace function public.get_progress() returns jsonb language plpgsql stable security invoker set search_path=public,pg_temp as $$
declare result jsonb:='{}'; t text; items jsonb;
begin
 if auth.uid() is null then raise exception 'Log eerst in'; end if;
 foreach t in array array['goals','exercises','routines','workouts','workout_exercises','sets','books','subjects','deadlines','tasks','notes'] loop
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
 if jsonb_typeof(changes)<>'array' or jsonb_array_length(changes)>20000 then raise exception 'Ongeldige wijzigingslijst'; end if;
 -- Serialiseert gelijktijdige transacties van hetzelfde account, inclusief retries.
 perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text,0));
 for c in select * from jsonb_array_elements(changes) loop
  k:=c->>'kind'; row_id:=(c->>'id')::uuid; operation_id:=(c->>'opId')::uuid;
  if k is null or k not in ('goals','exercises','routines','workouts','workout_exercises','sets','books','subjects','deadlines','tasks','notes') or row_id is null or operation_id is null or not c ? 'data' then raise exception 'Ongeldige wijziging'; end if;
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
revoke all on function public.get_progress() from public,anon;
revoke all on function public.apply_changes(jsonb) from public,anon;
grant execute on function public.get_progress(),public.apply_changes(jsonb) to authenticated;

-- Bron: supabase/migrations/202612110001_tasks_fitness_weight.sql
-- Additief: bestaande doelen, trainingen en School blijven behouden.

create or replace function public.valid_progress_data(kind text, d jsonb)
returns boolean language plpgsql immutable set search_path = public, pg_temp as $$
declare k text; v jsonb; required text[]; allowed text[]; n numeric;
begin
 if jsonb_typeof(d) <> 'object' or d->>'id' is null then return false; end if;
 perform (d->>'id')::uuid;
 required := case kind
 when 'body_weights' then array['id','date','kg']
 when 'goals' then array['id','title','period','date','target','count','done']
 when 'exercises' then array['id','name','type','weightMode','custom']
 when 'routines' then array['id','name','items']
 when 'workouts' then array['id','name','startedAt','endedAt','routineId']
 when 'workout_exercises' then array['id','workoutId','exerciseId','position']
 when 'sets' then array['id','workoutExerciseId','position','weight','reps','seconds','done']
 when 'books' then array['id','title','author','pages','page','note','status','readDate']
 when 'subjects' then array['id','name','archived']
 when 'deadlines' then array['id','subjectId','title','date','time','done']
 when 'tasks' then array['id','subjectId','title','done','deadlineId']
 when 'notes' then array['id','subjectId','title','text','updatedAt'] end;
 if required is null or not d ?& required then return false; end if;
 allowed := required;
 if kind='goals' then allowed:=allowed||array['position']; end if;
 if kind='body_weights' and (jsonb_typeof(d->'kg')<>'number' or (d->>'kg')::numeric<=0 or (d->>'kg')::numeric>1000) then return false; end if;
 for k in select jsonb_object_keys(d) loop if not k=any(allowed) then return false; end if; end loop;
 for k,v in select * from jsonb_each(d) loop
  if k in ('done','archived','custom') and jsonb_typeof(v)<>'boolean' then return false; end if;
  if k in ('title','name','author','note','text','period','type','weightMode','status') and jsonb_typeof(v)<>'string' then return false; end if;
  if k in ('name','title') and (length(v#>>'{}')>200 or (kind<>'notes' and length(trim(v#>>'{}'))=0)) then return false; end if;
  if k in ('note','text') and length(v#>>'{}')>50000 then return false; end if;
  if k='text' and length(v#>>'{}')=0 then return false; end if;
  if k='author' and length(v#>>'{}')>200 then return false; end if;
  if k in ('workoutId','workoutExerciseId','exerciseId','subjectId','deadlineId','routineId') then
   if v='null'::jsonb then if k not in ('deadlineId','routineId') then return false; end if;
   else if jsonb_typeof(v)<>'string' then return false; end if; perform (v#>>'{}')::uuid; end if;
  end if;
  if k in ('position','target','count','weight','reps','seconds','pages','page') then
   if v='null'::jsonb then if k not in ('target','weight','reps','seconds','pages') then return false; end if;
   else
    if jsonb_typeof(v)<>'number' then return false; end if;
    n:=(v#>>'{}')::numeric;
    if n<0 or n>1000000 or (k not in ('weight','position') and n<>trunc(n)) or (k in ('target','pages') and n<1) then return false; end if;
   end if;
  end if;
  if k in ('date','readDate') then
   if v='null'::jsonb then if k<>'readDate' then return false; end if;
   else if jsonb_typeof(v)<>'string' or (v#>>'{}') !~ '^\d{4}-\d{2}-\d{2}$' then return false; end if; perform (v#>>'{}')::date; end if;
  end if;
  if k in ('startedAt','endedAt','updatedAt') then
   if v='null'::jsonb then if k<>'endedAt' then return false; end if;
   else if jsonb_typeof(v)<>'string' or (v#>>'{}') !~ '^\d{4}-\d{2}-\d{2}T.*Z$' then return false; end if; perform (v#>>'{}')::timestamptz; end if;
  end if;
  if k='time' and v<>'null'::jsonb and (jsonb_typeof(v)<>'string' or (v#>>'{}') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$') then return false; end if;
 end loop;
 if kind='goals' then
  if d->>'period' not in ('day','week','month','year') then return false; end if;
  if d->>'date' <> to_char(date_trunc(d->>'period',(d->>'date')::date::timestamp),'YYYY-MM-DD') then return false; end if;
 end if;
 if kind='exercises' and (d->>'type' not in ('weight_reps','reps','bodyweight','time','weight_time') or d->>'weightMode' not in ('total','per_hand','extra')) then return false; end if;
 if kind='workouts' and d->>'endedAt' is not null and (d->>'endedAt')::timestamptz < (d->>'startedAt')::timestamptz then return false; end if;
 if kind='books' and (d->>'status' not in ('wish','reading','read') or (d->>'pages' is not null and (d->>'page')::numeric>(d->>'pages')::numeric) or (d->>'status'='read' and d->>'readDate' is null)) then return false; end if;
 if kind='routines' then
  if jsonb_typeof(d->'items')<>'array' or jsonb_array_length(d->'items')>100 then return false; end if;
  for v in select * from jsonb_array_elements(d->'items') loop
   if jsonb_typeof(v)<>'object' or not v ?& array['exerciseId','sets'] or (select count(*) from jsonb_object_keys(v))<>2 then return false; end if;
   perform (v->>'exerciseId')::uuid;
   if v->>'exerciseId' is null or jsonb_typeof(v->'sets')<>'number' or (v->>'sets')::numeric<1 or (v->>'sets')::numeric>100 or (v->>'sets')::numeric<>trunc((v->>'sets')::numeric) then return false; end if;
  end loop;
 end if;
 return true;
exception when others then return false;
end $$;


create table public.body_weights (
 id uuid not null, user_id uuid not null default auth.uid() references auth.users(id) on delete cascade, data jsonb not null,
 measurement_date text generated always as (data->>'date') stored,
 primary key(user_id,id), unique(user_id,measurement_date),
 constraint valid_data check(public.valid_progress_data('body_weights',data) and id=(data->>'id')::uuid)
);
alter table public.body_weights enable row level security;
create policy own_records on public.body_weights for all to authenticated using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);
grant select,insert,update,delete on public.body_weights to authenticated;
create or replace function public.get_progress() returns jsonb language plpgsql stable security invoker set search_path=public,pg_temp as $$
declare result jsonb:='{}'; t text; items jsonb;
begin
 if auth.uid() is null then raise exception 'Log eerst in'; end if;
 foreach t in array array['goals','exercises','routines','workouts','workout_exercises','sets','books','subjects','deadlines','tasks','notes','body_weights'] loop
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
 if jsonb_typeof(changes)<>'array' or jsonb_array_length(changes)>20000 then raise exception 'Ongeldige wijzigingslijst'; end if;
 -- Serialiseert gelijktijdige transacties van hetzelfde account, inclusief retries.
 perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text,0));
 for c in select * from jsonb_array_elements(changes) loop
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
revoke all on function public.get_progress() from public,anon;
revoke all on function public.apply_changes(jsonb) from public,anon;
grant execute on function public.get_progress(),public.apply_changes(jsonb) to authenticated;

-- Bron: supabase/migrations/202612110002_security.sql
-- Additieve beveiliging; wijzigt of verwijdert geen persoonlijke records.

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

-- Bron: supabase/migrations/202612110003_sports_notes_ideas.sql
-- Additief: sportgegevens als sessiesnapshot, meetnotities en private verbeterideeën.
-- Geen bestaande records worden gewijzigd. Alleen uitvoeren na eigenaarakkoord.

create schema if not exists app_private;
revoke all on schema app_private from public,anon;
grant usage on schema app_private to authenticated;
create or replace function app_private.valid_progress_data_v3(kind text, d jsonb)
returns boolean language plpgsql immutable set search_path = public, pg_temp as $$
declare k text; v jsonb; required text[]; allowed text[]; n numeric;
begin
 if jsonb_typeof(d) <> 'object' or d->>'id' is null then return false; end if;
 perform (d->>'id')::uuid;
 required := case kind
 when 'body_weights' then array['id','date','kg']
 when 'goals' then array['id','title','period','date','target','count','done']
 when 'exercises' then array['id','name','type','weightMode','custom']
 when 'routines' then array['id','name','items']
 when 'workouts' then array['id','name','startedAt','endedAt','routineId']
 when 'workout_exercises' then array['id','workoutId','exerciseId','position']
 when 'sets' then array['id','workoutExerciseId','position','weight','reps','seconds','done']
 when 'books' then array['id','title','author','pages','page','note','status','readDate']
 when 'subjects' then array['id','name','archived']
 when 'deadlines' then array['id','subjectId','title','date','time','done']
 when 'tasks' then array['id','subjectId','title','done','deadlineId']
 when 'notes' then array['id','subjectId','title','text','updatedAt'] end;
 if required is null or not d ?& required then return false; end if;
 allowed := required;
 if kind='goals' then allowed:=allowed||array['position']; end if;
 if kind='body_weights' and (jsonb_typeof(d->'kg')<>'number' or (d->>'kg')::numeric<=0 or (d->>'kg')::numeric>1000) then return false; end if;
 for k in select jsonb_object_keys(d) loop if not k=any(allowed) then return false; end if; end loop;
 for k,v in select * from jsonb_each(d) loop
  if k in ('done','archived','custom') and jsonb_typeof(v)<>'boolean' then return false; end if;
  if k in ('title','name','author','note','text','period','type','weightMode','status') and jsonb_typeof(v)<>'string' then return false; end if;
  if k in ('name','title') and (length(v#>>'{}')>200 or (kind<>'notes' and length(trim(v#>>'{}'))=0)) then return false; end if;
  if k in ('note','text') and length(v#>>'{}')>50000 then return false; end if;
  if k='text' and length(v#>>'{}')=0 then return false; end if;
  if k='author' and length(v#>>'{}')>200 then return false; end if;
  if k in ('workoutId','workoutExerciseId','exerciseId','subjectId','deadlineId','routineId') then
   if v='null'::jsonb then if k not in ('deadlineId','routineId') then return false; end if;
   else if jsonb_typeof(v)<>'string' then return false; end if; perform (v#>>'{}')::uuid; end if;
  end if;
  if k in ('position','target','count','weight','reps','seconds','pages','page') then
   if v='null'::jsonb then if k not in ('target','weight','reps','seconds','pages') then return false; end if;
   else
    if jsonb_typeof(v)<>'number' then return false; end if;
    n:=(v#>>'{}')::numeric;
    if n<0 or n>1000000 or (k not in ('weight','position') and n<>trunc(n)) or (k in ('target','pages') and n<1) then return false; end if;
   end if;
  end if;
  if k in ('date','readDate') then
   if v='null'::jsonb then if k<>'readDate' then return false; end if;
   else if jsonb_typeof(v)<>'string' or (v#>>'{}') !~ '^\d{4}-\d{2}-\d{2}$' then return false; end if; perform (v#>>'{}')::date; end if;
  end if;
  if k in ('startedAt','endedAt','updatedAt') then
   if v='null'::jsonb then if k<>'endedAt' then return false; end if;
   else if jsonb_typeof(v)<>'string' or (v#>>'{}') !~ '^\d{4}-\d{2}-\d{2}T.*Z$' then return false; end if; perform (v#>>'{}')::timestamptz; end if;
  end if;
  if k='time' and v<>'null'::jsonb and (jsonb_typeof(v)<>'string' or (v#>>'{}') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$') then return false; end if;
 end loop;
 if kind='goals' then
  if d->>'period' not in ('day','week','month','year') then return false; end if;
  if d->>'date' <> to_char(date_trunc(d->>'period',(d->>'date')::date::timestamp),'YYYY-MM-DD') then return false; end if;
 end if;
 if kind='exercises' and (d->>'type' not in ('weight_reps','reps','bodyweight','time','weight_time') or d->>'weightMode' not in ('total','per_hand','extra')) then return false; end if;
 if kind='workouts' and d->>'endedAt' is not null and (d->>'endedAt')::timestamptz < (d->>'startedAt')::timestamptz then return false; end if;
 if kind='books' and (d->>'status' not in ('wish','reading','read') or (d->>'pages' is not null and (d->>'page')::numeric>(d->>'pages')::numeric) or (d->>'status'='read' and d->>'readDate' is null)) then return false; end if;
 if kind='routines' then
  if jsonb_typeof(d->'items')<>'array' or jsonb_array_length(d->'items')>100 then return false; end if;
  for v in select * from jsonb_array_elements(d->'items') loop
   if jsonb_typeof(v)<>'object' or not v ?& array['exerciseId','sets'] or (select count(*) from jsonb_object_keys(v))<>2 then return false; end if;
   perform (v->>'exerciseId')::uuid;
   if v->>'exerciseId' is null or jsonb_typeof(v->'sets')<>'number' or (v->>'sets')::numeric<1 or (v->>'sets')::numeric>100 or (v->>'sets')::numeric<>trunc((v->>'sets')::numeric) then return false; end if;
  end loop;
 end if;
 return true;
exception when others then return false;
end $$;
revoke all on function app_private.valid_progress_data_v3(text,jsonb) from public,anon,authenticated;
grant execute on function app_private.valid_progress_data_v3(text,jsonb) to authenticated;

create or replace function public.valid_progress_data(kind text, d jsonb)
returns boolean language plpgsql immutable set search_path=public,pg_temp as $$
declare sport text; b jsonb; k text; v jsonb; fields text[]; cursor_time timestamptz; pending boolean:=false;
begin
 if jsonb_typeof(d) is distinct from 'object' then return false; end if;
 if kind='ideas' then
  if not d ?& array['id','title','details','done'] or (select count(*) from jsonb_object_keys(d))<>4 then return false; end if;
  perform (d->>'id')::uuid;
  return jsonb_typeof(d->'id')='string' and jsonb_typeof(d->'title')='string' and length(trim(d->>'title')) between 1 and 200 and jsonb_typeof(d->'details')='string' and length(d->>'details')<=50000 and jsonb_typeof(d->'done')='boolean';
 end if;
 if kind='body_weights' then
  if d ? 'note' and (jsonb_typeof(d->'note') is distinct from 'string' or length(d->>'note')>50000) then return false; end if;
  return app_private.valid_progress_data_v3(kind,d-'note');
 end if;
 if kind not in ('routines','workouts') then return app_private.valid_progress_data_v3(kind,d); end if;
 sport:=coalesce(d->>'sport','strength');
 if d ? 'sport' and jsonb_typeof(d->'sport') is distinct from 'string' then return false; end if;
 if sport not in ('strength','cardio','hyrox') then return false; end if;
 if sport='cardio' then
  if jsonb_typeof(d->'activity') is distinct from 'string' or d->>'activity' not in ('run','treadmill','cycle','bike','row','ski','elliptical','stairs','walk') then return false; end if;
  if d ? 'distanceKm' and d->'distanceKm'<>'null'::jsonb and (jsonb_typeof(d->'distanceKm')<>'number' or (d->>'distanceKm')::numeric<=0 or (d->>'distanceKm')::numeric>1000000) then return false; end if;
 elsif d ?| array['activity','distanceKm'] then return false;
 end if;
 if sport<>'strength' and kind='routines' and d->'items'<>'[]'::jsonb then return false; end if;
 if sport='hyrox' then
  if jsonb_typeof(d->'steps') is distinct from 'array' or jsonb_array_length(d->'steps') not between 1 and 100 then return false; end if;
  if (select count(distinct value->>'id') from jsonb_array_elements(d->'steps'))<>jsonb_array_length(d->'steps') then return false; end if;
  fields:=array['id','activity','target','unit','weight'];
  if kind='workouts' then fields:=fields||array['startedAt','endedAt','actual']; cursor_time:=(d->>'startedAt')::timestamptz; end if;
  for b in select * from jsonb_array_elements(d->'steps') loop
   if jsonb_typeof(b) is distinct from 'object' or not b ?& fields or exists(select 1 from jsonb_object_keys(b) x where not x=any(fields)) then return false; end if;
   perform (b->>'id')::uuid;
   if jsonb_typeof(b->'id')<>'string' or jsonb_typeof(b->'activity')<>'string' or b->>'activity' not in ('run','ski','sled_push','sled_pull','burpees','row','carry','lunges','wall_balls') then return false; end if;
   if b->>'unit' is distinct from (case when b->>'activity'='wall_balls' then 'reps' else 'm' end) then return false; end if;
   if jsonb_typeof(b->'target')<>'number' or (b->>'target')::numeric<=0 or (b->>'target')::numeric>1000000 then return false; end if;
   if b->'weight'<>'null'::jsonb and (jsonb_typeof(b->'weight')<>'number' or (b->>'weight')::numeric<0 or (b->>'weight')::numeric>1000000) then return false; end if;
   if kind='workouts' then
    if b->'actual'<>'null'::jsonb and (jsonb_typeof(b->'actual')<>'number' or (b->>'actual')::numeric<0 or (b->>'actual')::numeric>1000000) then return false; end if;
    foreach k in array array['startedAt','endedAt'] loop
     v:=b->k;
     if v<>'null'::jsonb then
      if jsonb_typeof(v)<>'string' or (v#>>'{}') !~ '^\d{4}-\d{2}-\d{2}T.*Z$' then return false; end if;
      perform (v#>>'{}')::timestamptz;
     end if;
    end loop;
    if pending then
     if b->>'startedAt' is not null or b->>'endedAt' is not null then return false; end if;
    else
     if b->>'startedAt' is null or (b->>'startedAt')::timestamptz is distinct from cursor_time then return false; end if;
     if b->>'endedAt' is null then pending:=true;
     else
      if (b->>'endedAt')::timestamptz<cursor_time then return false; end if;
      cursor_time:=(b->>'endedAt')::timestamptz;
     end if;
    end if;
   end if;
  end loop;
  if kind='workouts' and ((d->>'endedAt' is not null and (pending or cursor_time is distinct from (d->>'endedAt')::timestamptz)) or (d->>'endedAt' is null and not pending)) then return false; end if;
 elsif d ? 'steps' then return false;
 end if;
 return app_private.valid_progress_data_v3(kind,d-array['sport','activity','distanceKm','steps']);
exception when others then return false;
end $$;

create table public.ideas (
 id uuid not null, user_id uuid not null default auth.uid() references auth.users(id) on delete cascade, data jsonb not null,
 primary key(user_id,id), constraint valid_data check(public.valid_progress_data('ideas',data) and id=(data->>'id')::uuid)
);
alter table public.ideas enable row level security;
create policy own_records on public.ideas for all to authenticated using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);
revoke all on public.ideas from public,anon,authenticated;
grant select,insert,update,delete on public.ideas to authenticated;

create or replace function public.get_progress() returns jsonb language plpgsql stable security invoker set search_path=public,pg_temp as $$
declare result jsonb:='{}'; t text; items jsonb;
begin
 if auth.uid() is null then raise exception 'Log eerst in'; end if;
 foreach t in array array['goals','exercises','routines','workouts','workout_exercises','sets','books','subjects','deadlines','tasks','notes','body_weights','ideas'] loop
  execute format('select coalesce(jsonb_agg(data order by id),''[]''::jsonb) from public.%I where user_id=auth.uid()',t) into items;
  result:=result||jsonb_build_object(t,items);
 end loop;
 return result;
end $$;
-- Tombstones blijven buiten back-ups en de Data API, maar vallen onder dezelfde accountgrens.
create table app_private.deleted_training_records (
 user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 kind text not null check(kind in ('workouts','workout_exercises','sets')), id uuid not null,
 primary key(user_id,kind,id)
);
alter table app_private.deleted_training_records enable row level security;
create policy own_records on app_private.deleted_training_records for all to authenticated using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);
revoke all on app_private.deleted_training_records from public,anon,authenticated;
grant select,insert on app_private.deleted_training_records to authenticated;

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
  if k is null or k not in ('goals','exercises','routines','workouts','workout_exercises','sets','books','subjects','deadlines','tasks','notes','body_weights','ideas') or row_id is null or operation_id is null or not c ? 'data' then raise exception 'Ongeldige wijziging'; end if;
  insert into public.sync_receipts(user_id,op_id) values(auth.uid(),operation_id) on conflict do nothing;
  get diagnostics inserted=row_count;
  if inserted=0 then continue; end if;
  if c->'data'<>'null'::jsonb and (
   exists(select 1 from app_private.deleted_training_records t where t.user_id=auth.uid() and t.kind=k and t.id=row_id)
   or (k='sets' and exists(select 1 from app_private.deleted_training_records t where t.user_id=auth.uid() and t.kind='workout_exercises' and t.id::text=c->'data'->>'workoutExerciseId'))
  ) then continue; end if;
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
revoke all on function public.get_progress(),public.apply_changes(jsonb),public.valid_progress_data(text,jsonb) from public,anon,authenticated;
grant execute on function public.get_progress(),public.apply_changes(jsonb),public.valid_progress_data(text,jsonb) to authenticated;
notify pgrst,'reload schema';

-- Bron: supabase/migrations/202612140001_finance_bucketlist_books.sql
-- Additief: financiën, bucketlist en boeken (niet uitgelezen, omslag).
-- Bestaande records worden niet gewijzigd. Accountscheiding via RLS blijft gelijk.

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

-- Bron: supabase/migrations/202612150001_bank_link.sql
-- Bankkoppeling (Enable Banking, alleen leestoegang). Alleen de server-side Edge Function
-- (service role) leest of schrijft deze tabellen: RLS aan, geen policies, geen grants.
create table if not exists public.bank_states (
 state text primary key check (state ~ '^eb-[0-9a-f-]{36}$'),
 user_id uuid not null references auth.users(id) on delete cascade,
 created_at timestamptz not null default now(),
 used boolean not null default false
);
create table if not exists public.bank_links (
 user_id uuid primary key references auth.users(id) on delete cascade,
 env text not null check (env in ('sandbox','production')),
 session_id text not null,
 account_uid text not null,
 psu_headers text[] not null default '{}',
 valid_until timestamptz,
 last_sync timestamptz,
 created_at timestamptz not null default now()
);
alter table public.bank_states enable row level security;
alter table public.bank_links enable row level security;
revoke all on public.bank_states, public.bank_links from public, anon, authenticated;

-- Bron: supabase/migrations/202612150002_bank_grants.sql
-- Alleen de server-side Edge Function (service_role) mag de banktabellen lezen/schrijven.
do $g$
begin
 if exists (select 1 from pg_roles where rolname = 'service_role') then
  grant select, insert, update, delete on public.bank_states, public.bank_links to service_role;
 end if;
end $g$;

-- Bron: supabase/migrations/202612160001_finance_school_extras.sql
-- Niet-destructief: optionele velden 'raw' (originele omschrijving) bij transacties en 'color' bij vakken.
-- Bestaande gegevens blijven ongewijzigd geldig.
create or replace function public.valid_record(kind text, d jsonb)
returns boolean language plpgsql immutable set search_path=public,pg_temp as $$
begin
 if jsonb_typeof(d) is distinct from 'object' then return false; end if;
 if kind='books' then
  if d ? 'cover' and (jsonb_typeof(d->'cover') is distinct from 'string' or length(d->>'cover')>300000 or left(d->>'cover',11)<>'data:image/') then return false; end if;
  if d->>'status'='unfinished' then return public.valid_progress_data(kind,(d-'cover')||'{"status":"reading"}'::jsonb); end if;
  return public.valid_progress_data(kind,d-'cover');
 end if;
 if kind='subjects' and d ? 'color' then
  if jsonb_typeof(d->'color')<>'string' or (d->>'color' not in ('blue','green','purple','pink','yellow','red','gray') and d->>'color' !~ '^#[0-9a-f]{6}$') then return false; end if;
  return public.valid_progress_data(kind,d-'color');
 end if;
 if kind='transactions' then
  if d ? 'raw' then
   if jsonb_typeof(d->'raw')<>'string' or length(d->>'raw')>500 then return false; end if;
   d := d-'raw';
  end if;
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
alter table public.subjects drop constraint valid_data;
alter table public.subjects add constraint valid_data check(public.valid_record('subjects',data) and id=(data->>'id')::uuid);

-- Laat de Data API de nieuwe functies en tabellen herkennen.
notify pgrst, 'reload schema';
commit;
