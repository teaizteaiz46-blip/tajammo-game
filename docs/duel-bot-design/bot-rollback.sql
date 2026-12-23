-- =====================================================================================
-- bot-rollback.sql — الرجوع الكامل عن bot.sql («tajammo_duel_bot»)
--
-- ⚠️ بأمر صاحب التطبيق بس. بمعاملة وحدة (psql: الملف كله؛ apply_migration: اللي بين begin وcommit
--    بلا begin/commit). قبلها الأسرع: update public.tajammo_bot_settings set enabled = false,
--    test_uids = '{}' where id = 1;  (يوقف البوت بلا ما نشيل شي).
-- ⚠️ الطابور ينقفل لحظة (ALTER TABLE + DROP/CREATE الدالة) — بوقت هادئ.
-- ⚠️ tajammo_duel_match و tajammo_duel_unmatch تحت منسوخات **حرفياً** من القاعدة الحية يوم
--    2026-12-23 (pg_get_functiondef؛ md5 07011886e178e5f91c39804dfbd6ff43 و 3427fc8c0560ba597294f24da5fb3fbd).
-- ⚠️ النسخة الجديدة من التطبيق تدز p_bot: بعد الرجوع أول طلب يفشل (الدالة مو موجودة) وترجع تسأل
--    بلاه (احتياطها) — البحث ما ينكسر.
-- بعدها: احذف الدالة tajammo-duel-bot من لوحة Supabase (Edge Functions).
-- =====================================================================================
begin;
set local lock_timeout = '800ms';

-- ١. الـtrigger (أول شي — ما ياخذ أحد بعد)
drop trigger if exists tajammo_duel_queue_bot on public.tajammo_duel_queue;

-- ٢. tajammo_duel_match القديمة (٤ معاملات) بدل الجديدة (٥)
drop function if exists public.tajammo_duel_match(text, integer, integer, boolean, boolean);

CREATE OR REPLACE FUNCTION public.tajammo_duel_match(p_ticket text, p_ver integer, p_secs integer DEFAULT 20, p_flex boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_me      public.tajammo_duel_queue%rowtype;
  v_partner public.tajammo_duel_queue%rowtype;
  v_flex    boolean := coalesce(p_flex, false);
  v_uid     uuid := public.tajammo_real_uid();
  v_room    text;
  v_my_role text;
  v_secs    integer;
  v_waiting integer;
begin
  if p_ticket is null or p_ticket !~ '^[0-9a-f]{32}$'
     or p_ver is null or p_ver < 1 or p_ver > 1000
     or p_secs is null or p_secs not in (5, 10, 15, 20) then
    return jsonb_build_object('status', 'bad_input');
  end if;

  -- كل التلاگي يمشي واحد ورا الثاني — الطلب قليل وهيچ ماكو اثنين ياخذون نفس الشخص
  perform pg_advisory_xact_lock(hashtext('tajammo_duel_match'));

  -- تنظيف: المنتظر اللي اختفى، واللي تلاگى من زمان
  delete from public.tajammo_duel_queue
   where room is null and seen_at < now() - interval '15 seconds';
  delete from public.tajammo_duel_queue
   where matched_at < now() - interval '2 minutes';

  select * into v_me from public.tajammo_duel_queue q where q.ticket = p_ticket;

  -- إذا من قبل تلاگيت، نرجعلك نفس الغرفة ونفس الوقت وما نلمس شي
  if found and v_me.room is not null then
    return jsonb_build_object('status', 'matched', 'room', v_me.room,
                              'role', v_me.role, 'secs', v_me.secs);
  end if;

  -- تذكرة جديدة والطابور مليان
  if not found then
    select count(*) into v_waiting from public.tajammo_duel_queue q where q.room is null;
    if v_waiting >= 200 then
      return jsonb_build_object('status', 'busy');
    end if;
  end if;

  -- توكن حساب انحذف (يبقى صالح لحد ساعة) = نعامله بلا حساب، مو نفشل بالـFK
  if v_uid is not null and not exists (select 1 from auth.users u where u.id = v_uid) then
    v_uid := null;
  end if;

  -- نسجّل أو نحدّث «آخر مرة شفناك» ويّا الوقت والتوسيع (ممكن يوسّع بنص البحث)؛
  -- created_at يبقى مثل ما هو حتى ما يخسر دوره. uid = حسابي (أو null) — بس حتى نتجنب الحظر
  insert into public.tajammo_duel_queue as q (ticket, ver, secs, flex, uid)
  values (p_ticket, p_ver, p_secs, v_flex, v_uid)
  on conflict (ticket) do update
     set seen_at = now(), ver = excluded.ver,
         secs = excluded.secs, flex = excluded.flex, uid = excluded.uid
  returning q.* into v_me;

  -- واحد ثاني منتظر بنفس النسخة وبعده حي (سأل آخر ٦ ثواني)، ووقته يناسب:
  -- نفس الوقت، أو آني موسّع، أو هو موسّع. اللي نفس الوقت أول، وبعدها الأقدم.
  -- وما بيني وبينه حظر (إذا الاثنين مسجّلين)
  select * into v_partner
    from public.tajammo_duel_queue q
   where q.room is null
     and q.ver = p_ver
     and q.ticket <> p_ticket
     and q.seen_at > now() - interval '6 seconds'
     and (q.secs = p_secs or v_flex or q.flex)
     and (v_uid is null or q.uid is null
          or not exists (select 1 from public.tajammo_user_blocks b
                          where (b.blocker_id = v_uid and b.blocked_id = q.uid)
                             or (b.blocker_id = q.uid and b.blocked_id = v_uid)))
   order by (q.secs = p_secs) desc, q.created_at, q.ticket
   limit 1;

  if not found then
    return jsonb_build_object('status', 'waiting');
  end if;

  v_room := replace(gen_random_uuid()::text, '-', '');

  -- الأقدم هو الـ host، وإذا نفس الوقت فالتذكرة الأصغر
  if (v_me.created_at, v_me.ticket) < (v_partner.created_at, v_partner.ticket) then
    v_my_role := 'host';
  else
    v_my_role := 'guest';
  end if;

  -- وقت اللعبة
  if v_partner.secs = p_secs then
    v_secs := p_secs;              -- نفس الوقت
  elsif not v_flex then
    v_secs := p_secs;              -- آني ما وسّعت (يعني هو اللي وسّع) ← وقتي
  elsif not v_partner.flex then
    v_secs := v_partner.secs;      -- هو ما وسّع ← وقته
  elsif v_my_role = 'host' then
    v_secs := p_secs;              -- الاثنين وسّعوا ← وقت الـ host
  else
    v_secs := v_partner.secs;
  end if;

  -- (trigger tajammo_duel_queue_forget_uid يمسح uid من الصفين هنا)
  update public.tajammo_duel_queue q
     set room = v_room, role = v_my_role, matched_at = now(), secs = v_secs
   where q.ticket = v_me.ticket;
  update public.tajammo_duel_queue q
     set room = v_room,
         role = case when v_my_role = 'host' then 'guest' else 'host' end,
         matched_at = now(),
         secs = v_secs
   where q.ticket = v_partner.ticket;

  return jsonb_build_object('status', 'matched', 'room', v_room,
                            'role', v_my_role, 'secs', v_secs);
end
$function$;
revoke all on function public.tajammo_duel_match(text, integer, integer, boolean) from public;
grant execute on function public.tajammo_duel_match(text, integer, integer, boolean) to anon, authenticated, service_role;

-- ٣. tajammo_duel_unmatch القديمة (نفس التوقيع — الصلاحيات تبقى)
CREATE OR REPLACE FUNCTION public.tajammo_duel_unmatch(p_ticket text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_me public.tajammo_duel_queue%rowtype;
begin
  if p_ticket is null or p_ticket !~ '^[0-9a-f]{32}$' then
    return jsonb_build_object('status', 'bad_input');
  end if;

  perform pg_advisory_xact_lock(hashtext('tajammo_duel_match'));

  -- نفس تنظيف tajammo_duel_match حتى ما نرجّع غرفة قديمة
  delete from public.tajammo_duel_queue
   where room is null and seen_at < now() - interval '15 seconds';
  delete from public.tajammo_duel_queue
   where matched_at < now() - interval '2 minutes';

  select * into v_me from public.tajammo_duel_queue q where q.ticket = p_ticket;

  if found and v_me.room is not null then
    return jsonb_build_object('status', 'matched', 'room', v_me.room,
                              'role', v_me.role, 'secs', v_me.secs);
  end if;

  delete from public.tajammo_duel_queue q where q.ticket = p_ticket;
  return jsonb_build_object('status', 'cancelled');
end
$function$;

-- ٤. دوال البوت
drop function if exists public.tajammo_duel_bot_claim();
drop function if exists public.tajammo_bot_take(bigint, text);
drop function if exists public.tajammo_bot_done(bigint, text, text, integer, integer, text);
drop function if exists public.tajammo_bot_purge();

-- ٥. الجداول (السجل ينشال هم — إذا تريد تحتفظ بيه، علّق السطر الأخير)
drop table if exists public.tajammo_bot_runs;
drop table if exists public.tajammo_bot_settings;
drop table if exists public.tajammo_bot_matches;

-- ٦. العمودين بالطابور
alter table public.tajammo_duel_queue drop constraint if exists tajammo_duel_queue_opp_check;
alter table public.tajammo_duel_queue drop column if exists opp, drop column if exists bot_ok;

-- ٧. «بوت» ترجع مسموحة بأسماء الأصدقاء (bot.sql هو اللي ضافها — ما چانت قبله)
delete from public.tajammo_name_banned_terms where term = 'بوت';

notify pgrst, 'reload schema';
commit;
