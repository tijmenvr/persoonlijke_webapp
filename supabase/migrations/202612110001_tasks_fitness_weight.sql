-- Additief: bestaande doelen, trainingen en School blijven behouden.
begin;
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


commit;
