-- =====================================================================================
-- bot.sql — migration «tajammo_duel_bot»
-- «بوت تجمّع 🤖» — بوت بالسيرفر ياخذ اللاعب اللي يدوّر على «لاعب عشوائي» إذا ماكو إنسان (لاعب
-- أو عضو فريق) خلال ~١٠ ثواني. التصميم: docs/duel-bot-design/design.md (قرارات صاحب التطبيق
-- 2026-12-23: كل الموصى بيه بالقسم ٨).
--
-- ✅ انطبقت على الحي 2026-12-24 (migration 20261224212457 tajammo_duel_bot، بأمر صاحب التطبيق «طبّقه هسه»)،
--    بعد ما bot-test.sql عبر بمعاملة ترجع، و**قبل** دمج العميل بـmain. البوت **طافي** (enabled = false،
--    test_uids فارغ). 2026-12-24: اندمج بـmain (3e8248b)، والدالة tajammo-duel-bot انرفعت (النسخة ١،
--    verify_jwt = false). الباقي — وضع التجربة وتشغيله للكل — كل وحدة بأمره.
-- ⚠️ شلون تنطبق:
--    - بـ apply_migration (اسمها tajammo_duel_bot): انسخ **بس** النص اللي بين
--      «>>> MIGRATION BODY START» و«<<< MIGRATION BODY END» (أول سطر كود بيه هو
--      `set local lock_timeout`). لا تنسخ begin/commit — apply_migration يلفّه بمعاملته.
--    - بـ psql: الملف كله (begin … commit تحت هي بس لهالطريقة).
-- ⚠️ القاعدة مشتركة (مشروع «AppStore») — هذا الملف يلمس بس tajammo_* (ويستخدم net.http_post و
--    extensions.gen_random_bytes). ما يلمس جداول الفريق ولا دوالها (يقرا tajammo_staff و
--    tajammo_staff_settings بس)، ولا trigger الإشعارات (tajammo_duel_queue_notify) ولا العدّاد.
-- ⚠️ الأقفال (المعاملة أقل من ثانية). lock_timeout = 800ms — أقل بهواية من statement_timeout مال anon
--    (٣ ثواني)، لأن طلبات اللاعبين تصف ورا انتظارنا لقفل الطابور. إذا فشل بـlock timeout = ولا شي انطبق،
--    أعده بوقت أهدأ. الطابور (ALTER TABLE + DROP/CREATE الدالة + CREATE TRIGGER) آخر شي — البحث
--    العشوائي يوكف لحظة لحد الـcommit. ما يقفل auth.users ولا جداول الفريق.
--
-- شنو يسوي:
--   ١. tajammo_bot_settings (صف واحد) — enabled (طافي)، test_uids (وضع التجربة: البوت ياخذ بس تذاكر
--      هالحسابات حتى لو طافي)، grace_secs (١٠)، max_live (١٠ سوا)، hourly_cap (٢٠٠ بالساعة)،
--      rematch_max (١)، ver (نسخة البروتوكول اللي ياخذها — ١)، paused_until (القاطع التلقائي)،
--      cap_hour/cap_count (عدّاد الساعة).
--   ٢. tajammo_bot_runs — تشغيل لكل لعبة بوت: رقم + رمز لمرة وحدة (٣٢ hex) + الغرفة + وقت السؤال +
--      النسخة + شكد انتظر اللاعب. **مؤقت:** ينمسح أول ما اللعبة تخلص (tajammo_bot_done)، وأي صف أقدم
--      من ١٠ دقايق ينمسح (كسول) وينكتب بالسجل «error». ولا شي عن اللاعب (لا تذكرة، لا حساب).
--   ٣. tajammo_bot_matches — سجل: **الساعة بس** (UTC)، وقت السؤال، ثواني الانتظار، النتيجة
--      (played/no_host/left/error)، كم جولة، كم صح جاوب البوت بآخر جولة، منو فاز. بلا أي شي يدل على
--      اللاعب. ينمسح بعد ١٨٠ يوم (كسول، بـtajammo_bot_done).
--   ٤. tajammo_duel_queue: bot_ok (الجهاز يكدر يعرض البوت — آخر قيمة من tajammo_duel_match) و opp
--      ('bot' = انطابق ويّا البوت). علامتين، وينمسحن ويّا الصف (دقيقتين بعد المطابقة).
--   ٥. tajammo_duel_match(p_ticket, p_ver, p_secs, p_flex, p_bot boolean default false) — **نفس الدالة
--      الحية حرف بحرف** زائد (كل تغيير معلّم بـ«🤖»): تحفظ bot_ok، و«matched» يرجّع 'opp': 'bot' إذا
--      الصف انطابق ويّا البوت. الدالة القديمة (٤ معاملات) تنشال بنفس المعاملة — وإلا PostgREST يحتار
--      بين اثنين (PGRST203). النسخ القديمة تنادي بـ٢ أو ٤ معاملات ← نفس الدالة بالقيم الافتراضية.
--      tajammo_duel_unmatch — نفس التوقيع، و«matched» يرجّع opp هم (التطبيق ممكن يلكى الغرفة من
--      جواب الطلعة بآخر لحظة — لازم يعرف إنه بوت هناك هم).
--   ٦. trigger مؤجّل tajammo_duel_queue_bot (CONSTRAINT TRIGGER AFTER UPDATE OF seen_at، DEFERRABLE
--      INITIALLY DEFERRED، WHEN room is null وbot_ok وعمر التذكرة ≥ ٦ ثواني) ← tajammo_duel_bot_claim():
--      نفس نمط tajammo_duel_queue_notify بالضبط. يشتغل وقت الـcommit لسؤال اللاعب (بعد ما
--      tajammo_duel_match ما لكى لاعب حقيقي، وبعده ماسك قفل المطابقة). ياخذ اللاعب بس إذا:
--        (enabled، أو uid التذكرة بـtest_uids)، وما موقوف (paused_until)، والتذكرة بعدها تنتظر
--        وعمرها ≥ grace_secs، وماكو عضو فريق «⚡ تلقائي» جاهز بنفس النسخة (claims_enabled — هو ياخذه)،
--        والألعاب الشغّالة < max_live، وبالساعة < hourly_cap.
--      وقتها: الغرفة + role='host' + matched_at + opp='bot' بصف اللاعب، صف بـtajammo_bot_runs، وطلب
--      net.http_post لـtajammo-duel-bot ({id, token}، مهلة ٢ ثانية — pg_net يرسل بعد الـcommit).
--      lock_timeout = 100ms وأي خطأ ينبلع (والـsubtransaction يرجّع اللي كتبه) — البحث ما يفشل بسببه.
--      اسمه يجي قبل «…_notify» بالترتيب، فإذا البوت أخذ اللاعب، الإشعار يشوف الغرفة ويسكت.
--      القاطع: ٣ تشغيلات أو أكثر خلال ١٠ دقايق ما انأخذت خلال ٢٠ ثانية (الدالة واكعة) ← البوت ما
--      ياخذ أحد ١٠ دقايق (paused_until).
--   ٧. tajammo_bot_take(p_id, p_token) — service_role: يرجّع {room, secs, ver, rematch_max} **مرة وحدة**
--      وخلال ٢٠ ثانية من الطلب. tajammo_bot_done(p_id, p_token, p_outcome, p_rounds, p_right, p_winner) —
--      service_role: يكتب سطر السجل ويمسح التشغيل.
--   ٨. «بوت» كلمة محجوزة بأسماء الأصدقاء (tajammo_name_banned_terms — «bot» و«تجمع» محجوزات من قبل):
--      حتى ما أحد ينتحل البوت بشاشة النهاية (قرار ٢).
--
-- ── مفاتيح الإطفاء (بلا تحديث للتطبيق) ───────────────────────────────────────────
--   كل البوت (الناعم — اللعبة الشغّالة تكمل لآخرها):
--     update public.tajammo_bot_settings set enabled = false, test_uids = '{}' where id = 1;
--   الـtrigger نفسه (الصلب):
--     alter table public.tajammo_duel_queue disable trigger tajammo_duel_queue_bot;
--   الحدود: update public.tajammo_bot_settings set max_live = 5, hourly_cap = 100 where id = 1;
--   المهلة:  update public.tajammo_bot_settings set grace_secs = 15 where id = 1;
--   (بأي حالة البوت طافي، اللاعب يوصل للكمبيوتر بالجهاز مثل قبل.)
--
-- ── الرجوع الكامل (rollback) ───────────────────────────────────────────────────
--   bot-rollback.sql (جنب هذا الملف) — بمعاملة وحدة: يشيل الـtrigger، يرجّع tajammo_duel_match
--   (٤ معاملات) وtajammo_duel_unmatch حرفياً من القاعدة الحية (2026-12-23)، يشيل الدوال والجداول
--   والعمودين و«بوت» من الكلمات المحجوزة. وبعدها احذف الدالة tajammo-duel-bot من لوحة Supabase.
--   ⚠️ النسخة الجديدة من التطبيق تدز p_bot: بعد الرجوع تفشل أول مرة وترجع تسأل بلاه (احتياطها) —
--   البحث ما ينكسر.
--
-- ── التشغيل (كل خطوة بأمر صاحب التطبيق) ─────────────────────────────────────────
--   ١. رفع الدالة — ⚠️ لازم verify_jwt = false (الافتراضي true، وبيه pg_net يرجع 401 بسكوت والبوت
--      ما يجي أبداً — والقاطع يوقفه بعد ٣):
--        - Supabase MCP: deploy_edge_function name «tajammo-duel-bot»، verify_jwt: false، الملفات
--          index.ts و brain.js و proto.js من docs/duel-bot-design/tajammo-duel-bot/.
--        - أو CLI: supabase functions deploy tajammo-duel-bot --no-verify-jwt
--   ٢. وضع التجربة (حسابك بس — uuid من auth.users، لا تكتبه بالريبو):
--        update public.tajammo_bot_settings set test_uids = array['<uuid>']::uuid[] where id = 1;
--      ادخل بحسابك، «🎲 العب ويّا لاعب عشوائي»، انتظر ~١٠ ثواني ← «لكينالك خصم: بوت تجمّع 🤖».
--   ٣. للكل: update public.tajammo_bot_settings set enabled = true, test_uids = '{}' where id = 1;
--   فحوصات:
--     select * from public.tajammo_bot_settings;
--     select count(*) filter (where taken_at is null) as untaken, count(*) as live from public.tajammo_bot_runs;
--     select at, outcome, count(*), round(avg(bot_right), 1) as right_avg,
--            count(*) filter (where winner = 'player') as player_won
--       from public.tajammo_bot_matches where at > now() - interval '1 day' group by 1, 2 order by 1 desc, 2;
--   إذا untaken يكبر = الدالة ما تشتغل (على الأغلب verify_jwt بعده true — ارفعها من جديد).
-- =====================================================================================

begin;   -- psql بس (apply_migration: انسخ الـBODY بس)

-- >>> MIGRATION BODY START
-- أقصى انتظار لكل قفل. لازم يبقى أقل بهواية من statement_timeout مال anon (٣ ثواني): لمن نصف ورا قفل
-- الطابور (آخر شي تحت)، طلبات اللاعبين تصف ورانا. إذا فشل بـ«lock timeout» = ولا شي انطبق، أعده بوقت أهدأ.
set local lock_timeout = '800ms';

-- ═════════════════════ ١. الإعدادات ═════════════════════
create table if not exists public.tajammo_bot_settings (
  id           smallint primary key default 1,
  enabled      boolean not null default false,
  test_uids    uuid[] not null default '{}',
  grace_secs   integer not null default 10,
  max_live     integer not null default 10,
  hourly_cap   integer not null default 200,
  rematch_max  integer not null default 1,
  ver          integer not null default 1,
  paused_until timestamptz,
  cap_hour     timestamptz,
  cap_count    integer not null default 0,
  constraint tajammo_bot_settings_one check (id = 1),
  constraint tajammo_bot_settings_test_uids_check check (cardinality(test_uids) <= 10),
  constraint tajammo_bot_settings_grace_check check (grace_secs between 6 and 25),
  constraint tajammo_bot_settings_live_check check (max_live between 0 and 50),
  constraint tajammo_bot_settings_cap_check check (hourly_cap between 0 and 2000),
  constraint tajammo_bot_settings_rematch_check check (rematch_max between 0 and 3),
  constraint tajammo_bot_settings_ver_check check (ver between 1 and 1000),
  constraint tajammo_bot_settings_count_check check (cap_count >= 0)
);
insert into public.tajammo_bot_settings (id) values (1) on conflict (id) do nothing;

comment on table public.tajammo_bot_settings is
  '«بوت تجمّع 🤖» — صف واحد. enabled طافي لحد ما صاحب التطبيق يشغّله؛ test_uids = البوت ياخذ بس هالحسابات (حتى لو طافي).';
comment on column public.tajammo_bot_settings.grace_secs is 'البوت ياخذ التذكرة بس إذا عمرها هالكثر ثواني أو أكثر (٦–٢٥).';
comment on column public.tajammo_bot_settings.max_live is 'أقصى ألعاب بوت بنفس الوقت.';
comment on column public.tajammo_bot_settings.hourly_cap is 'أقصى ألعاب بوت بالساعة (cap_hour/cap_count).';
comment on column public.tajammo_bot_settings.rematch_max is 'كم «🔁 جولة ثانية» يقبل البوت (بس إذا اللاعب ضغطها أول).';
comment on column public.tajammo_bot_settings.ver is
  'نسخة بروتوكول المبارزة اللي البوت يحچيها (DUEL_PROTO_VER = ١). البوت ياخذ بس تذاكر هالنسخة — تطبيق جديد بنسخة ثانية ما ينطابق ويّا بوت قديم.';
comment on column public.tajammo_bot_settings.paused_until is 'القاطع التلقائي: الدالة ما اشتغلت ٣ مرات خلال ١٠ دقايق ← ماكو بوت لحد هالوقت.';

-- ═════════════════════ ٢. التشغيلات (مؤقت) ═════════════════════
create table if not exists public.tajammo_bot_runs (
  id         bigint generated always as identity primary key,
  token      text not null default encode(extensions.gen_random_bytes(16), 'hex'),
  room       text not null,
  secs       integer not null,
  ver        integer not null,
  waited_s   integer not null,
  created_at timestamptz not null default now(),
  taken_at   timestamptz,
  constraint tajammo_bot_runs_token_check check (token ~ '^[0-9a-f]{32}$'),
  constraint tajammo_bot_runs_room_check check (room ~ '^[0-9a-f]{32}$'),
  constraint tajammo_bot_runs_secs_check check (secs in (5, 10, 15, 20)),
  constraint tajammo_bot_runs_ver_check check (ver between 1 and 1000),
  constraint tajammo_bot_runs_waited_check check (waited_s between 0 and 3600)
);
create index if not exists tajammo_bot_runs_created_idx on public.tajammo_bot_runs (created_at);
comment on table public.tajammo_bot_runs is
  '«بوت تجمّع 🤖» — لعبة بوت شغّالة: رمز لمرة وحدة للدالة + الغرفة. ينمسح لمن تخلص، أو بعد ١٠ دقايق (كسول). ولا شي عن اللاعب.';

-- ═════════════════════ ٣. السجل ═════════════════════
-- الوقت بالساعة بس (مثل tajammo_staff_matches) — حتى السطر ما ينربط بلعبة أو بلاعب
create table if not exists public.tajammo_bot_matches (
  id        bigint generated always as identity primary key,
  at        timestamptz not null default date_trunc('hour', now(), 'UTC'),
  secs      integer not null,
  waited_s  integer not null,
  outcome   text not null,
  rounds    smallint not null default 0,
  bot_right smallint,
  winner    text,
  constraint tajammo_bot_matches_secs_check check (secs in (5, 10, 15, 20)),
  constraint tajammo_bot_matches_waited_check check (waited_s between 0 and 3600),
  constraint tajammo_bot_matches_outcome_check check (outcome in ('played', 'no_host', 'left', 'error')),
  constraint tajammo_bot_matches_rounds_check check (rounds between 0 and 4),
  constraint tajammo_bot_matches_right_check check (bot_right between 0 and 7),
  constraint tajammo_bot_matches_winner_check check (winner in ('bot', 'player', 'tie'))
);
create index if not exists tajammo_bot_matches_at_idx on public.tajammo_bot_matches (at);
comment on table public.tajammo_bot_matches is
  '«بوت تجمّع 🤖» — سجل: الساعة (UTC)، وقت السؤال، الانتظار، النتيجة، صح البوت بآخر جولة، منو فاز. بلا لاعب. ١٨٠ يوم.';

alter table public.tajammo_bot_settings enable row level security;
alter table public.tajammo_bot_runs     enable row level security;
alter table public.tajammo_bot_matches  enable row level security;

-- الصلاحيات الافتراضية بـ public تنطي anon/authenticated كلشي — نشيلها صراحة (ولا policy: المتصفح ما يشوف شي)
revoke all on table public.tajammo_bot_settings from public, anon, authenticated;
revoke all on table public.tajammo_bot_runs     from public, anon, authenticated;
revoke all on table public.tajammo_bot_matches  from public, anon, authenticated;
-- وتسلسلات الـidentity (الافتراضي ينطيها usage لـanon/authenticated)
do $$
declare v_t text;
begin
  foreach v_t in array array['public.tajammo_bot_runs', 'public.tajammo_bot_matches'] loop
    execute format('revoke all on sequence %s from public, anon, authenticated',
                   pg_get_serial_sequence(v_t, 'id'));
  end loop;
end
$$;

-- ═════════════════════ ٤. «بوت» محجوزة بأسماء الأصدقاء ═════════════════════
-- نفس علامات «bot» و«تجمع» الموجودة (whole_word + exact). الفلتر يشتغل وقت القراءة هم، فأي اسم
-- موافَق عليه بيه هالكلمة يصير «لاعب N» للغرباء
insert into public.tajammo_name_banned_terms (term, whole_word, exact)
values ('بوت', true, true)
on conflict (term) do nothing;

-- ═════════════════════ ٥. دوال الدالة (service_role بس) ═════════════════════

-- تنظيف كسول: تشغيل أقدم من ١٠ دقايق = الدالة ما خلصت (واكعة، أو ما اشتغلت أصلاً) ← سطر «error»
-- بالسجل وينمسح. بس الصفوف اللي محد ماسكها (skip locked) — ما ننتظر أحد
create or replace function public.tajammo_bot_purge()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  with gone as (
    delete from public.tajammo_bot_runs r
     where r.id in (select x.id from public.tajammo_bot_runs x
                     where x.created_at < now() - interval '10 minutes'
                     order by x.id limit 100
                       for update skip locked)
    returning r.secs, r.waited_s
  )
  insert into public.tajammo_bot_matches (secs, waited_s, outcome)
  select g.secs, g.waited_s, 'error' from gone g;
end
$$;
comment on function public.tajammo_bot_purge() is
  'داخلية: تشغيلات بوت أقدم من ١٠ دقايق ← سطر «error» بالسجل وتنمسح.';

-- الدالة تاخذ التشغيل بالرمز: مرة وحدة، وخلال ٢٠ ثانية من الطلب (بعدها اللاعب أصلاً رجع يدوّر)
create or replace function public.tajammo_bot_take(p_id bigint, p_token text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_run public.tajammo_bot_runs%rowtype;
  v_rm  integer;
begin
  if p_id is null or p_id <= 0 or p_token is null or p_token !~ '^[0-9a-f]{32}$' then
    return null;
  end if;
  perform public.tajammo_bot_purge();
  update public.tajammo_bot_runs r
     set taken_at = now()
   where r.id = p_id
     and r.token = p_token
     and r.taken_at is null
     and r.created_at > now() - interval '20 seconds'
  returning * into v_run;
  if not found then
    return null;
  end if;
  select b.rematch_max into v_rm from public.tajammo_bot_settings b where b.id = 1;
  return jsonb_build_object('room', v_run.room, 'secs', v_run.secs, 'ver', v_run.ver,
                            'rematch_max', coalesce(v_rm, 0));
end
$$;
comment on function public.tajammo_bot_take(bigint, text) is
  'service_role: الدالة tajammo-duel-bot تاخذ تشغيل بالرمز (مرة وحدة، < ٢٠ ثانية) ← الغرفة ووقت السؤال.';

-- اللعبة خلصت (بأي طريقة): سطر بالسجل ويمسح التشغيل. نفس الرمز، وبس تشغيل انأخذ
create or replace function public.tajammo_bot_done(p_id bigint, p_token text, p_outcome text,
                                                   p_rounds integer, p_right integer, p_winner text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_secs   integer;
  v_waited integer;
begin
  if p_id is null or p_id <= 0 or p_token is null or p_token !~ '^[0-9a-f]{32}$'
     or p_outcome is null or p_outcome not in ('played', 'no_host', 'left', 'error')
     or p_rounds is null or p_rounds not between 0 and 4
     or (p_right is not null and p_right not between 0 and 7)
     or (p_winner is not null and p_winner not in ('bot', 'player', 'tie')) then
    return jsonb_build_object('status', 'bad_input');
  end if;
  delete from public.tajammo_bot_runs r
   where r.id = p_id and r.token = p_token and r.taken_at is not null
  returning r.secs, r.waited_s into v_secs, v_waited;
  if not found then
    return null;
  end if;
  insert into public.tajammo_bot_matches (secs, waited_s, outcome, rounds, bot_right, winner)
  values (v_secs, v_waited, p_outcome, p_rounds::smallint, p_right::smallint, p_winner);
  -- عمر السجل ١٨٠ يوم (كسول — دفعات صغيرة)
  delete from public.tajammo_bot_matches m
   where m.id in (select x.id from public.tajammo_bot_matches x
                   where x.at < now() - interval '180 days'
                   order by x.id limit 500
                     for update skip locked);
  return jsonb_build_object('status', 'ok');
end
$$;
comment on function public.tajammo_bot_done(bigint, text, text, integer, integer, text) is
  'service_role: لعبة البوت خلصت ← سطر بالسجل (الساعة بس) ويمسح التشغيل.';

-- ═════════════════════ ٦. الـtrigger: البوت ياخذ اللاعب ═════════════════════
-- يشتغل وقت الـcommit لسؤال لاعب صارله ≥ ٦ ثواني (الـWHEN)، بعد ما tajammo_duel_match ما لكاله لاعب.
-- كل شي داخل بلوك exception: أي خطأ (أو انتظار قفل > 100ms) ينبلع ويرجع كلشي كتبه — البحث ما يفشل.
create or replace function public.tajammo_duel_bot_claim()
returns trigger
language plpgsql
security definer
set search_path = ''
set lock_timeout = '100ms'
as $$
declare
  v_set  public.tajammo_bot_settings%rowtype;
  v_q    public.tajammo_duel_queue%rowtype;
  v_hour timestamptz;
  v_room text;
  v_id   bigint;
  v_tok  text;
begin
  begin
    -- أرخص فحص أول (يشتغل لكل سؤال من لاعب صارله ٦ ثواني): البوت شغّال (أو وضع التجربة)؟ مو موقوف؟
    select * into v_set from public.tajammo_bot_settings b where b.id = 1;
    if not found or not (v_set.enabled or cardinality(v_set.test_uids) > 0)
       or v_set.paused_until > now() then
      return null;
    end if;

    -- نفس قفل المطابقة (tajammo_duel_match بنفس المعاملة ماسكه أصلاً — القفل يتكرر بلا انتظار).
    -- إذا مو ماسكه (تحديث من مكان ثاني) ننتظر لحد 100ms وبعدها خطأ ينبلع
    perform pg_advisory_xact_lock(hashtext('tajammo_duel_match'));

    -- التذكرة بعدها تنتظر (ما انطابقت بنفس الطلب ولا انشالت)، تسأل هسه، وتكدر تعرض البوت
    select * into v_q from public.tajammo_duel_queue q where q.ticket = new.ticket for update;
    if not found or v_q.room is not null or not v_q.bot_ok or v_q.ver <> v_set.ver
       or v_q.created_at > now() - make_interval(secs => v_set.grace_secs)
       or v_q.seen_at <= now() - interval '6 seconds' then
      return null;
    end if;
    -- وضع التجربة: البوت طافي للكل، بس هالحسابات ياخذها
    if not v_set.enabled and (v_q.uid is null or not (v_q.uid = any (v_set.test_uids))) then
      return null;
    end if;

    -- عضو فريق «⚡ تلقائي» فاتح الصفحة، بالدوام، فاضي، ونفس النسخة: هو ياخذه (الفريق قبل البوت)
    if exists (select 1 from public.tajammo_staff_settings t where t.id = 1 and t.claims_enabled)
       and exists (select 1 from public.tajammo_staff s
                    where s.active and s.auto and s.duty_until > now()
                      and s.seen_at > now() - interval '6 seconds'
                      and s.ver = v_q.ver
                      and not (s.room is not null and coalesce(s.playing_until > now(), false))) then
      return null;
    end if;

    -- القاطع: ٣ تشغيلات أو أكثر خلال ١٠ دقايق ما انأخذت خلال ٢٠ ثانية = الدالة واكعة ← نوقف ١٠ دقايق
    -- (حتى اللاعبين ما ينحجزون لبوت ما يجي — التطبيق ينتظر ١٢ ثانية ويرجع يدوّر)
    if (select count(*) from public.tajammo_bot_runs r
         where r.taken_at is null
           and r.created_at <= now() - interval '20 seconds'
           and r.created_at > now() - interval '10 minutes') >= 3 then
      update public.tajammo_bot_settings b set paused_until = now() + interval '10 minutes' where b.id = 1;
      return null;
    end if;

    -- الألعاب الشغّالة: انأخذت خلال آخر ٤٠٠ ثانية (أقصى عمر الدالة)، أو بعدها تنتظر الدالة (< ٢٠ ثانية)
    if (select count(*) from public.tajammo_bot_runs r
         where (r.taken_at is not null and r.taken_at > now() - interval '400 seconds')
            or (r.taken_at is null and r.created_at > now() - interval '20 seconds')) >= v_set.max_live then
      return null;
    end if;

    -- سقف الساعة (UTC)
    v_hour := date_trunc('hour', now(), 'UTC');
    if v_set.cap_hour = v_hour and v_set.cap_count >= v_set.hourly_cap then
      return null;
    end if;
    if v_set.hourly_cap = 0 or v_set.max_live = 0 then
      return null;
    end if;

    -- ناخذه: الغرفة بصف اللاعب (هو صاحب الغرفة، ووقت السؤال وقته هو). trigger
    -- tajammo_duel_queue_forget_uid يمسح uid هنا (مثل أي مطابقة). ما نلمس seen_at — فما نشغّل نفسنا
    v_room := replace(gen_random_uuid()::text, '-', '');
    update public.tajammo_duel_queue q
       set room = v_room, role = 'host', matched_at = now(), opp = 'bot'
     where q.ticket = v_q.ticket;

    update public.tajammo_bot_settings b
       set cap_count = case when b.cap_hour = v_hour then b.cap_count + 1 else 1 end,
           cap_hour  = v_hour
     where b.id = 1;

    perform public.tajammo_bot_purge();
    insert into public.tajammo_bot_runs (room, secs, ver, waited_s)
    values (v_room, v_q.secs, v_q.ver,
            least(greatest(0, floor(extract(epoch from now() - v_q.created_at))), 3600)::integer)
    returning id, token into v_id, v_tok;

    perform net.http_post(
      url := 'https://pajxormplmloivyankji.supabase.co/functions/v1/tajammo-duel-bot',
      body := jsonb_build_object('id', v_id, 'token', v_tok),
      headers := '{"Content-Type": "application/json"}'::jsonb,
      timeout_milliseconds := 2000);
  exception when others then
    null;   -- البوت مو أهم من البحث: أي خطأ هنا ما يوكّف بحث اللاعب (وكلشي كتبناه يرجع)
  end;
  return null;
end
$$;
comment on function public.tajammo_duel_bot_claim() is
  'trigger (deferred) على tajammo_duel_queue: تذكرة bot_ok تنتظر ≥ grace_secs وقت الـcommit وماكو فريق ⚡ جاهز '
  '← «بوت تجمّع 🤖» ياخذها (opp = bot) ويطلب tajammo-duel-bot. بالحدود والقاطع. أي خطأ ينبلع.';

-- ═════════════════════ ٧. الطابور: العمودين + دوال المطابقة + الـtrigger (آخر شي) ═════════════════════
-- من هنا لحد الـcommit البحث العشوائي يوكف لحظة (قفل الطابور)
alter table public.tajammo_duel_queue
  add column if not exists bot_ok boolean not null default false,
  add column if not exists opp text;
do $$
begin
  if not exists (select 1 from pg_catalog.pg_constraint c
                  where c.conrelid = 'public.tajammo_duel_queue'::regclass and c.conname = 'tajammo_duel_queue_opp_check') then
    alter table public.tajammo_duel_queue add constraint tajammo_duel_queue_opp_check check (opp = 'bot');
  end if;
end
$$;
comment on column public.tajammo_duel_queue.bot_ok is '🤖 تطبيق اللاعب يكدر يعرض «بوت تجمّع» (p_bot — آخر قيمة). علامة، مو بيانات عن اللاعب.';
comment on column public.tajammo_duel_queue.opp is '🤖 ''bot'' = انطابق ويّا «بوت تجمّع» — جواب «matched» يحمله (opp) فالتطبيق يكتب «بوت» عليه.';

-- الدالة القديمة (٤ معاملات) تنشال — اثنين بنفس الاسم وPostgREST يحتار (PGRST203)
drop function if exists public.tajammo_duel_match(text, integer, integer, boolean);

-- نفس الدالة الحية (2026-12-23، md5(pg_get_functiondef) = 07011886e178e5f91c39804dfbd6ff43) حرف بحرف،
-- والتغييرات معلّمة «🤖»: p_bot، bot_ok بالتسجيل، وopp بجواب «matched» (بس لمن الصف انطابق ويّا البوت)
create or replace function public.tajammo_duel_match(p_ticket text, p_ver integer, p_secs integer default 20, p_flex boolean default false, p_bot boolean default false)
 returns jsonb
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  v_me      public.tajammo_duel_queue%rowtype;
  v_partner public.tajammo_duel_queue%rowtype;
  v_flex    boolean := coalesce(p_flex, false);
  v_bot     boolean := coalesce(p_bot, false);   -- 🤖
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
  -- 🤖 وإذا ويّا البوت: opp = 'bot' (التطبيق يكتب «بوت تجمّع 🤖» عليه — من هنا بس، مو من القناة)
  if found and v_me.room is not null then
    return jsonb_build_object('status', 'matched', 'room', v_me.room,
                              'role', v_me.role, 'secs', v_me.secs)
           || case when v_me.opp = 'bot' then jsonb_build_object('opp', 'bot') else '{}'::jsonb end;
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
  -- 🤖 bot_ok = تطبيقي يكدر يعرض البوت (آخر قيمة)
  insert into public.tajammo_duel_queue as q (ticket, ver, secs, flex, uid, bot_ok)
  values (p_ticket, p_ver, p_secs, v_flex, v_uid, v_bot)
  on conflict (ticket) do update
     set seen_at = now(), ver = excluded.ver,
         secs = excluded.secs, flex = excluded.flex, uid = excluded.uid,
         bot_ok = excluded.bot_ok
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

-- نفس الدالة الحية (md5 = 3427fc8c0560ba597294f24da5fb3fbd) — بس «matched» يحمل opp هم (🤖)
create or replace function public.tajammo_duel_unmatch(p_ticket text)
 returns jsonb
 language plpgsql
 security definer
 set search_path to ''
as $function$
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
                              'role', v_me.role, 'secs', v_me.secs)
           || case when v_me.opp = 'bot' then jsonb_build_object('opp', 'bot') else '{}'::jsonb end;   -- 🤖
  end if;

  delete from public.tajammo_duel_queue q where q.ticket = p_ticket;
  return jsonb_build_object('status', 'cancelled');
end
$function$;

-- الـtrigger: drop بس إذا موجود — drop trigger يقفل الجدول قفل أقوى حتى لو الـtrigger ماكو
do $$
begin
  if exists (select 1 from pg_catalog.pg_trigger t
              where t.tgrelid = 'public.tajammo_duel_queue'::regclass and t.tgname = 'tajammo_duel_queue_bot') then
    drop trigger tajammo_duel_queue_bot on public.tajammo_duel_queue;
  end if;
end
$$;
-- بس UPDATE OF seen_at (سؤال ثاني أو أكثر من نفس التذكرة)، والـWHEN ينفحص هسه (مو مؤجّل): تذكرة
-- انطابقت، أو ما تدز p_bot، أو عمرها أقل من ٦ ثواني ما يتسجّل إلها شي أصلاً. اسمه قبل «…_notify»
-- بالترتيب الأبجدي = يشتغل قبله بنفس الـcommit
create constraint trigger tajammo_duel_queue_bot
  after update of seen_at on public.tajammo_duel_queue
  deferrable initially deferred
  for each row
  when (new.room is null and new.bot_ok and new.created_at <= now() - interval '6 seconds')
  execute function public.tajammo_duel_bot_claim();

-- ═════════════════════ ٨. الصلاحيات ═════════════════════
-- الافتراضي بـ public ينطي EXECUTE للكل — نشيله، ونرجّعه بس للي لازم
revoke all on function public.tajammo_duel_match(text, integer, integer, boolean, boolean)              from public;
grant execute on function public.tajammo_duel_match(text, integer, integer, boolean, boolean)           to anon, authenticated, service_role;
revoke all on function public.tajammo_duel_unmatch(text)                                                 from public;
grant execute on function public.tajammo_duel_unmatch(text)                                              to anon, authenticated, service_role;

revoke all on function public.tajammo_duel_bot_claim()                                                   from public, anon, authenticated;
revoke all on function public.tajammo_bot_purge()                                                        from public, anon, authenticated;
revoke all on function public.tajammo_bot_take(bigint, text)                                             from public, anon, authenticated;
revoke all on function public.tajammo_bot_done(bigint, text, text, integer, integer, text)               from public, anon, authenticated;
grant execute on function public.tajammo_bot_take(bigint, text)                                          to service_role;
grant execute on function public.tajammo_bot_done(bigint, text, text, integer, integer, text)            to service_role;

comment on function public.tajammo_duel_match(text, integer, integer, boolean, boolean) is
  'البحث العشوائي (anon): نفس قبل + p_bot (🤖 يكدر يعرض البوت) و«matched» يحمل opp = bot إذا ويّا البوت.';
comment on function public.tajammo_duel_unmatch(text) is
  'الطلعة من الطابور (anon): نفس قبل، و«matched» يحمل opp = bot إذا ويّا البوت.';

-- PostgREST يحدّث قائمة الدوال (Supabase يسويها لحاله بعد DDL — هذا احتياط، ينبعث بعد الـcommit)
notify pgrst, 'reload schema';

-- <<< MIGRATION BODY END

commit;
