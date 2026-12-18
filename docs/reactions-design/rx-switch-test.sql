-- ═══════════════════════════════════════════════════════════════════════════
-- فحص rx-switch.sql — **يرجع (ROLLBACK): ما يبقى منه ولا شي بالقاعدة.**
--
-- شلون: انسخه كله وشغّله مرة وحدة على قاعدة «AppStore» (SQL editor أو execute_sql).
--   - نجح كله ← آخر نتيجة: «كل الفحوصات نجحت ✓ (ورجعت — ما تغيّر شي)».
--   - أي «FAIL …» ← وقف هناك، والمعاملة ما تنحفظ (ما تغيّر شي). صلّح وعيد قبل التطبيق.
-- القسم ١ نسخة حرفية من rx-switch.sql (بلا begin/commit/notify) — إذا تعدّل واحد، عدّل الثاني.
--
-- يفحص: android/ios بالجواب ما تغيّرت (يقارن بالجواب قبل التعديل)، rx يبدي true ونوعه
-- boolean، المفاتيح بس android/ios/rx، الجدول سطر واحد، بلا جلسة ← NOT_ADMIN، حساب عادي ←
-- NOT_ADMIN، المشرف يطفّي ويشغّل (وupdated_by = هو)، null ← BAD_INPUT، السطر انمسح ← rx
-- = true، SECURITY DEFINER وsearch_path فاضي، الصلاحيات (anon يقرا بس، ما يكتب، ولا يشوف
-- الجدول)، وبعدين فعلاً كـanon وكـauthenticated عادي.
-- المشرف: نلكاه من auth.users — أول حساب is_app_admin() يرجّعله true (ولا إيميل يطلع بالنتيجة).
-- ═══════════════════════════════════════════════════════════════════════════

begin;

-- ٠) جواب tajammo_app_gate_get قبل أي تعديل
create temp table _rx_t_before on commit drop as select public.tajammo_app_gate_get() as v;

-- نلبس جلسة (auth.uid()/auth.jwt()) — null = بلا جلسة
create function pg_temp._rx_t_as(p_uid uuid, p_email text) returns void
language plpgsql as $f$
begin
  perform set_config('request.jwt.claim.sub', coalesce(p_uid::text, ''), true);
  perform set_config('request.jwt.claim.email', coalesce(p_email, ''), true);
  perform set_config('request.jwt.claim.role', case when p_uid is null then 'anon' else 'authenticated' end, true);
  perform set_config('request.jwt.claims', case when p_uid is null then '' else
    jsonb_build_object('sub', p_uid, 'email', p_email, 'role', 'authenticated', 'aud', 'authenticated')::text end, true);
end $f$;

-- ══════════ ١) نفس rx-switch.sql ══════════
-- ---- الجدول: سطر واحد بس (id = 1) ----
create table if not exists public.tajammo_rx_switch (
  id          smallint    primary key default 1 check (id = 1),
  rx_on       boolean     not null default true,
  updated_at  timestamptz not null default now(),
  updated_by  uuid
);
comment on table public.tajammo_rx_switch is
  'تجمّع: زر إطفاء ردود الفعل بالمبارزة للكل (سطر واحد). يتقرا بـtajammo_app_gate_get ويتكتب بـtajammo_app_gate_set_rx (المشرف بس).';

-- RLS بلا ولا policy + بلا صلاحيات: محد يقرا أو يكتب الجدول مباشرة — بس من الدالتين
alter table public.tajammo_rx_switch enable row level security;
revoke all on table public.tajammo_rx_switch from public, anon, authenticated;

-- يبدي شغّال (قرار ٨: ردود الفعل تبين). إذا السطر موجود (انطبق قبل) ما نغيّره
insert into public.tajammo_rx_switch (id, rx_on) values (1, true)
on conflict (id) do nothing;

-- ---- القراءة: نفس الجواب القديم + rx ----
CREATE OR REPLACE FUNCTION public.tajammo_app_gate_get()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select jsonb_build_object(
    'android', coalesce(
      (select jsonb_build_object('force', g.force, 'min', g.min_version)
         from public.tajammo_app_gate g where g.platform = 'android'),
      jsonb_build_object('force', false, 'min', null)),
    'ios', coalesce(
      (select jsonb_build_object('force', g.force, 'min', g.min_version)
         from public.tajammo_app_gate g where g.platform = 'ios'),
      jsonb_build_object('force', false, 'min', null)),
    'rx', coalesce(
      (select s.rx_on from public.tajammo_rx_switch s where s.id = 1),
      true)
  );
$function$;

revoke all on function public.tajammo_app_gate_get() from public;
grant execute on function public.tajammo_app_gate_get() to anon, authenticated, service_role;

-- ---- الكتابة: المشرف بس ----
CREATE OR REPLACE FUNCTION public.tajammo_app_gate_set_rx(p_on boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_row public.tajammo_rx_switch%rowtype;
begin
  if auth.uid() is null or not coalesce(public.is_app_admin(), false) then
    raise exception 'NOT_ADMIN' using errcode = '42501';
  end if;
  if p_on is null then
    raise exception 'BAD_INPUT' using errcode = '22023';
  end if;

  insert into public.tajammo_rx_switch as s (id, rx_on, updated_at, updated_by)
  values (1, p_on, now(), auth.uid())
  on conflict (id) do update
     set rx_on      = excluded.rx_on,
         updated_at = now(),
         updated_by = excluded.updated_by
  returning s.* into v_row;

  return jsonb_build_object('rx', v_row.rx_on, 'updated_at', v_row.updated_at);
end
$function$;

comment on function public.tajammo_app_gate_set_rx(boolean) is
  'تجمّع: يشغّل/يطفّي ردود الفعل بالمبارزة للكل. المشرف بس (is_app_admin) — admin.html تبويب «😀 ردود الفعل».';

-- Supabase يعطي الدوال الجديدة لـanon بشكل تلقائي — نسحبها
revoke all on function public.tajammo_app_gate_set_rx(boolean) from public, anon;
grant execute on function public.tajammo_app_gate_set_rx(boolean) to authenticated, service_role;

-- ══════════ ٢) الفحوصات (كـpostgres) ══════════
do $t$
declare
  v_before jsonb := (select v from _rx_t_before);
  v_now    jsonb;
  v_res    jsonb;
  v_admin  uuid;
  v_email  text;
  v_row    public.tajammo_rx_switch%rowtype;
begin
  -- أ) الجواب: نفس القديم + rx
  if v_before ? 'rx' then
    raise notice 'ملاحظة: الجواب القديم بيه rx — يعني rx-switch.sql منطبق قبل';
  end if;
  v_now := public.tajammo_app_gate_get();
  if (v_now - 'rx') is distinct from (v_before - 'rx') then
    raise exception 'FAIL أ١: android/ios تغيّرت — قبل % بعد %', v_before, v_now;
  end if;
  if jsonb_typeof(v_now -> 'rx') is distinct from 'boolean' then
    raise exception 'FAIL أ٢: rx لازم boolean: %', v_now;
  end if;
  if not (v_before ? 'rx') and (v_now -> 'rx') is distinct from 'true'::jsonb then
    raise exception 'FAIL أ٣: rx لازم يبدي true: %', v_now;
  end if;
  if (select array_agg(k order by k) from jsonb_object_keys(v_now) k) is distinct from array['android', 'ios', 'rx'] then
    raise exception 'FAIL أ٤: المفاتيح لازم android/ios/rx بس: %', v_now;
  end if;

  -- ب) الجدول: سطر واحد، وما يقبل id ثاني
  if (select count(*) from public.tajammo_rx_switch) <> 1 then
    raise exception 'FAIL ب١: لازم سطر واحد';
  end if;
  begin
    insert into public.tajammo_rx_switch (id, rx_on) values (2, false);
    raise exception 'FAIL ب٢: قبل سطر ثاني';
  exception when check_violation then null;
  end;

  -- ج) الدوال: SECURITY DEFINER وsearch_path فاضي
  if not coalesce((select p.prosecdef and p.proconfig @> array['search_path=""']
                     from pg_proc p where p.oid = 'public.tajammo_app_gate_get()'::regprocedure), false) then
    raise exception 'FAIL ج١: get لازم SECURITY DEFINER وsearch_path فاضي';
  end if;
  if not coalesce((select p.prosecdef and p.proconfig @> array['search_path=""']
                     from pg_proc p where p.oid = 'public.tajammo_app_gate_set_rx(boolean)'::regprocedure), false) then
    raise exception 'FAIL ج٢: set_rx لازم SECURITY DEFINER وsearch_path فاضي';
  end if;

  -- د) بلا جلسة ← NOT_ADMIN
  perform pg_temp._rx_t_as(null, null);
  begin
    perform public.tajammo_app_gate_set_rx(false);
    raise exception 'FAIL د١: بلا جلسة وانحفظ';
  exception when insufficient_privilege then
    if sqlerrm <> 'NOT_ADMIN' then raise exception 'FAIL د١: %', sqlerrm; end if;
  end;

  -- هـ) حساب عادي (مو مشرف) ← NOT_ADMIN
  perform pg_temp._rx_t_as('7e57c0de-0000-4000-8000-000000000001'::uuid, 'rx-test@example.invalid');
  if coalesce(public.is_app_admin(), false) then
    raise exception 'FAIL هـ٠: حساب التجربة طلع مشرف؟!';
  end if;
  begin
    perform public.tajammo_app_gate_set_rx(false);
    raise exception 'FAIL هـ١: حساب عادي غيّر الإعداد';
  exception when insufficient_privilege then
    if sqlerrm <> 'NOT_ADMIN' then raise exception 'FAIL هـ١: %', sqlerrm; end if;
  end;
  if (public.tajammo_app_gate_get() -> 'rx') is distinct from (v_now -> 'rx') then
    raise exception 'FAIL هـ٢: الإعداد تغيّر بعد رفض';
  end if;

  -- و) المشرف: نلكاه، يطفّي ويشغّل
  v_admin := null;
  for v_admin, v_email in select u.id, u.email::text from auth.users u order by u.created_at loop
    perform pg_temp._rx_t_as(v_admin, v_email);
    exit when coalesce(public.is_app_admin(), false);
    v_admin := null;
  end loop;
  if v_admin is null then
    raise exception 'FAIL و٠: ما لكينا حساب is_app_admin() يرجّعله true — فحص المشرف ما يكمل';
  end if;
  perform pg_temp._rx_t_as(v_admin, v_email);

  v_res := public.tajammo_app_gate_set_rx(false);
  if (v_res -> 'rx') is distinct from 'false'::jsonb or not (v_res ? 'updated_at') then
    raise exception 'FAIL و١: جواب set_rx(false): %', v_res;
  end if;
  v_now := public.tajammo_app_gate_get();
  if (v_now -> 'rx') is distinct from 'false'::jsonb then
    raise exception 'FAIL و٢: get بعد الإطفاء: %', v_now;
  end if;
  if (v_now - 'rx') is distinct from (v_before - 'rx') then
    raise exception 'FAIL و٣: الإطفاء غيّر android/ios: %', v_now;
  end if;
  select * into v_row from public.tajammo_rx_switch where id = 1;
  if v_row.updated_by is distinct from v_admin or v_row.rx_on is distinct from false then
    raise exception 'FAIL و٤: السطر بعد الإطفاء غلط';
  end if;
  v_res := public.tajammo_app_gate_set_rx(true);
  if (v_res -> 'rx') is distinct from 'true'::jsonb
     or (public.tajammo_app_gate_get() -> 'rx') is distinct from 'true'::jsonb then
    raise exception 'FAIL و٥: الرجوع لشغّالة: %', v_res;
  end if;
  begin
    perform public.tajammo_app_gate_set_rx(null);
    raise exception 'FAIL و٦: null انقبل';
  exception when invalid_parameter_value then
    if sqlerrm <> 'BAD_INPUT' then raise exception 'FAIL و٦: %', sqlerrm; end if;
  end;

  -- ز) السطر انمسح ← شغّالة، والمشرف يرجّعه
  delete from public.tajammo_rx_switch;
  if (public.tajammo_app_gate_get() -> 'rx') is distinct from 'true'::jsonb then
    raise exception 'FAIL ز١: بلا سطر لازم rx = true';
  end if;
  perform public.tajammo_app_gate_set_rx(false);
  if (select count(*) from public.tajammo_rx_switch) <> 1
     or (public.tajammo_app_gate_get() -> 'rx') is distinct from 'false'::jsonb then
    raise exception 'FAIL ز٢: المشرف ما رجّع السطر';
  end if;

  -- ح) الصلاحيات
  if not has_function_privilege('anon', 'public.tajammo_app_gate_get()', 'execute')
     or not has_function_privilege('authenticated', 'public.tajammo_app_gate_get()', 'execute')
     or not has_function_privilege('service_role', 'public.tajammo_app_gate_get()', 'execute') then
    raise exception 'FAIL ح١: get لازم لـanon وauthenticated وservice_role';
  end if;
  if has_function_privilege('anon', 'public.tajammo_app_gate_set_rx(boolean)', 'execute') then
    raise exception 'FAIL ح٢: anon يكدر ينادي set_rx';
  end if;
  if not has_function_privilege('authenticated', 'public.tajammo_app_gate_set_rx(boolean)', 'execute')
     or not has_function_privilege('service_role', 'public.tajammo_app_gate_set_rx(boolean)', 'execute') then
    raise exception 'FAIL ح٣: set_rx لازم لـauthenticated وservice_role';
  end if;
  if has_table_privilege('anon', 'public.tajammo_rx_switch', 'select, insert, update, delete, truncate, references, trigger')
     or has_table_privilege('authenticated', 'public.tajammo_rx_switch', 'select, insert, update, delete, truncate, references, trigger') then
    raise exception 'FAIL ح٤: anon/authenticated عنده صلاحية على الجدول مباشرة';
  end if;
  if not (select c.relrowsecurity from pg_class c where c.oid = 'public.tajammo_rx_switch'::regclass) then
    raise exception 'FAIL ح٥: RLS مو مفعّل';
  end if;

  perform pg_temp._rx_t_as(null, null);
end $t$;

-- ══════════ ٣) فعلاً كـanon (التطبيق بلا حساب) — الإعداد هسه مطفّي من (ز) ══════════
select set_config('request.jwt.claim.sub', '', true), set_config('request.jwt.claims', '', true);
set local role anon;
do $t$
begin
  if (public.tajammo_app_gate_get() -> 'rx') is distinct from 'false'::jsonb then
    raise exception 'FAIL ط١: anon ما يقرا rx';
  end if;
  begin
    perform public.tajammo_app_gate_set_rx(true);
    raise exception 'FAIL ط٢: anon غيّر الإعداد';
  exception when insufficient_privilege then
    if sqlerrm = 'NOT_ADMIN' then raise exception 'FAIL ط٢: anon وصل للدالة (لازم ما عنده صلاحية أصلاً)'; end if;
  end;
  begin
    perform 1 from public.tajammo_rx_switch;
    raise exception 'FAIL ط٣: anon قرا الجدول';
  exception when insufficient_privilege then null;
  end;
end $t$;
reset role;

-- ══════════ ٤) فعلاً كـauthenticated عادي ══════════
select set_config('request.jwt.claim.sub', '7e57c0de-0000-4000-8000-000000000001', true),
       set_config('request.jwt.claims', '{"sub":"7e57c0de-0000-4000-8000-000000000001","role":"authenticated","aud":"authenticated"}', true);
set local role authenticated;
do $t$
begin
  if not (public.tajammo_app_gate_get() ? 'rx') then
    raise exception 'FAIL ي١: authenticated ما يقرا rx';
  end if;
  begin
    perform public.tajammo_app_gate_set_rx(true);
    raise exception 'FAIL ي٢: حساب عادي غيّر الإعداد';
  exception when insufficient_privilege then
    if sqlerrm <> 'NOT_ADMIN' then raise exception 'FAIL ي٢: %', sqlerrm; end if;
  end;
  begin
    update public.tajammo_rx_switch set rx_on = true;
    raise exception 'FAIL ي٣: authenticated عدّل الجدول مباشرة';
  exception when insufficient_privilege then null;
  end;
end $t$;
reset role;

rollback;

select 'كل الفحوصات نجحت ✓ (ورجعت — ما تغيّر شي)' as result;
