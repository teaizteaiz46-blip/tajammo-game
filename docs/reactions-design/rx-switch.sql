-- ═══════════════════════════════════════════════════════════════════════════
-- زر إطفاء ردود الفعل بالمبارزة — قرار ١٠ (design.md §٦ البند ١٠، store-texts-3.7.draft.md §٨)
--
-- ✅ **انطبق على القاعدة الحية 2026-12-19 بموافقة صاحب التطبيق** — migration `tajammo_rx_switch`
--    (20261219002312، بـapply_migration: نفس اللي بين begin; وcommit; حرفياً، وبعده notify). الشروط چانت:
--    ١) بعد ما rx-switch-test.sql ينشغل على نفس القاعدة ويطلع «كل الفحوصات نجحت» (هو يرجع
--       ROLLBACK، فما يبقى منه شي) — ✅ نجح على القاعدة الحية 2026-12-19 (ما بقى منه شي)،
--    ٢) وبموافقة صاحب التطبيق،
--    ٣) قبل إرسال 3.7 للمتاجر (الدمج بـmain قبله ما يضر: التطبيق يعتبرها شغّالة إذا الحقل
--       ماكو، واللوحة تكول «بعده مو موجود»).
--
-- يمس بس tajammo_*:
--   - جدول جديد public.tajammo_rx_switch — سطر واحد عام (شغّالة/مطفّية) + وكت التغيير + منو
--     غيّره (المشرف). **ولا شي من اللاعبين ينحفظ.**
--     ليش مو عمود بـtajammo_app_gate: ذاك الجدول سطر لكل منصة (android/ios) وفحوصاته عن
--     إجبار التحديث؛ إعداد عام واحد بسطر منفصل أوضح، وما يغيّر شي بإجبار التحديث.
--   - public.tajammo_app_gate_get(): نفس الجواب الحالي بالضبط (android/ios — شوف
--     live-gate-functions.sql) + مفتاح جديد بأعلى الـJSON: "rx": true|false (يبدي true، وإذا
--     السطر انمسح = true). النسخ القديمة تقرا res.data[platform] بس، فما تتأثر.
--   - دالة جديدة public.tajammo_app_gate_set_rx(p_on boolean): authenticated + is_app_admin()،
--     نفس نمط tajammo_app_gate_set.
-- الصلاحيات نفس live-gate-functions.sql: get ← anon, authenticated, service_role؛
-- set_rx ← authenticated, service_role (anon وpublic ممنوعين).
--
-- بعده انطبق rx-switch-fk.sql (2026-12-19): updated_by ← auth.users(id) on delete set null.
--
-- للتراجع (إذا احتجنا) — بهذا الترتيب، لأن get يقرا الجدول (drop table يشيل الربط ويّاه):
--   ١) رجّع tajammo_app_gate_get من live-gate-functions.sql (CREATE OR REPLACE)
--   ٢) drop function if exists public.tajammo_app_gate_set_rx(boolean);
--   ٣) drop table if exists public.tajammo_rx_switch;
--   ٤) notify pgrst, 'reload schema';
-- ═══════════════════════════════════════════════════════════════════════════

begin;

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

commit;

-- حتى PostgREST يشوف الدالة الجديدة فوراً
notify pgrst, 'reload schema';
