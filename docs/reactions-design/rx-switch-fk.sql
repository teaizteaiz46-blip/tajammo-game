-- ═══════════════════════════════════════════════════════════════════════════
-- زر إطفاء ردود الفعل — ربط «منو غيّره» (updated_by) بالحسابات. يجي بعد rx-switch.sql.
--
-- ✅ **انطبق على القاعدة الحية 2026-12-19 بموافقة صاحب التطبيق** — migration `tajammo_rx_switch_fk`
--    (20261219002601، نفس اللي بين begin; وcommit; حرفياً). قبله انشغل بمعاملة رجعت: الربط انضاف،
--    set_rx كمشرف حقيقي اشتغل وكتب رقمه، ورقم حساب ماكو انرفض (foreign_key_violation).
--
-- ليش: tajammo_rx_switch.updated_by چان uuid بلا ربط، فإذا مشرف حذف حسابه رقمه يبقى بالسطر
-- لحد التغيير الجاي. هسه مثل tajammo_app_gate بالضبط: references auth.users(id)
-- on delete set null — الحساب ينحذف ← الحقل ينصفّر تلقائياً.
--
-- آمن لـtajammo_app_gate_set_rx: يكتب auth.uid() بس بعد is_app_admin()، وهاي تقبل بس uid
-- موجود بـapp_admins، وapp_admins.user_id مربوط بـauth.users (on delete cascade) — يعني
-- المشرف دايماً موجود بـauth.users وما يصير خطأ ربط.
--
-- ⚠️ إضافة الربط تقفل auth.users لحظة (SHARE ROW EXCLUSIVE — يوقّف التسجيل/الدخول لكل تطبيقات
-- المشروع لحظتها؛ الجدول سطر واحد فالفحص فوري). lock_timeout ٣ ثواني: إذا ما لكى القفل يفشل
-- وما يتغيّر شي — عيده بعدين. ينعاد بأمان (drop if exists ← add).
--
-- للتراجع: alter table public.tajammo_rx_switch drop constraint if exists tajammo_rx_switch_updated_by_fkey;
--
-- الفحص بعده:
--   select pg_get_constraintdef(oid) from pg_constraint
--    where conrelid = 'public.tajammo_rx_switch'::regclass and contype = 'f';
--   ← FOREIGN KEY (updated_by) REFERENCES auth.users(id) ON DELETE SET NULL
-- ═══════════════════════════════════════════════════════════════════════════

begin;

set local lock_timeout = '3s';

alter table public.tajammo_rx_switch drop constraint if exists tajammo_rx_switch_updated_by_fkey;
alter table public.tajammo_rx_switch
  add constraint tajammo_rx_switch_updated_by_fkey
  foreign key (updated_by) references auth.users(id) on delete set null;

commit;
