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
