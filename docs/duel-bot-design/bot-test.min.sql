begin;
set local lock_timeout = '2s';
set local statement_timeout = '15s';
set local idle_in_transaction_session_timeout = '5s';
select pg_advisory_xact_lock(hashtext('tajammo_duel_match'));
create temp table _t_before on commit drop as
select p.oid::regprocedure::text as fn, md5(pg_get_functiondef(p.oid)) as md5
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public'
   and p.proname in ('tajammo_staff_poll', 'tajammo_staff_me', 'tajammo_duel_notify_search', 'tajammo_duel_count_search',
                     'tajammo_duel_queue_forget_uid', 'tajammo_real_uid', 'tajammo_name_problem',
                     'tajammo_set_friend_name', 'tajammo_record_duel', 'tajammo_duel_members');
create temp table _t_cols on commit drop as
select string_agg(column_name || ':' || data_type || ':' || coalesce(column_default, '') || ':' || is_nullable,
                  ',' order by ordinal_position) as cols
  from information_schema.columns
 where table_schema = 'public' and table_name = 'tajammo_duel_queue';
create temp table _t (k text primary key, v jsonb) on commit drop;
do $$
begin
  if not has_table_privilege(current_user, 'auth.users', 'insert') then
    raise exception 'FAIL pre: الدور % ما يكدر يضيف لـauth.users — الفحص يحتاج حسابات وهمية', current_user;
  end if;
  if exists (select 1 from auth.users u where u.id::text like '0a7e5702-0000-4000-8000-%') then
    raise exception 'FAIL pre: uuid وهمي موجود أصلاً بـauth.users — غيّر البادئة';
  end if;
  if exists (select 1 from pg_trigger t where t.tgrelid = 'auth.users'::regclass and not t.tgisinternal
                                         and (t.tgtype & 4) <> 0)
     and coalesce(current_setting('tt.allow_auth_triggers', true), '') <> 'on' then
    raise exception 'FAIL pre: auth.users عليه trigger على INSERT (%) — راجعه، وإذا مأمون: set tt.allow_auth_triggers = ''on'';',
      (select string_agg(t.tgname, ', ') from pg_trigger t
        where t.tgrelid = 'auth.users'::regclass and not t.tgisinternal and (t.tgtype & 4) <> 0);
  end if;
  if to_regclass('public.tajammo_bot_settings') is not null or to_regclass('public.tajammo_bot_runs') is not null
     or to_regclass('public.tajammo_bot_matches') is not null
     or exists (select 1 from information_schema.columns c
                 where c.table_schema = 'public' and c.table_name = 'tajammo_duel_queue' and c.column_name in ('bot_ok', 'opp'))
     or exists (select 1 from pg_trigger t where t.tgname = 'tajammo_duel_queue_bot')
     or to_regprocedure('public.tajammo_duel_match(text,integer,integer,boolean,boolean)') is not null then
    raise exception 'FAIL pre: bot.sql منطبق (كله أو قسم منه) — هذا الفحص لقاعدة قبله';
  end if;
  if to_regprocedure('public.tajammo_duel_match(text,integer,integer,boolean)') is null
     or to_regprocedure('public.tajammo_duel_unmatch(text)') is null then
    raise exception 'FAIL pre: دوال المطابقة الحية مو موجودة بالشكل المتوقع';
  end if;
  if md5(pg_get_functiondef('public.tajammo_duel_match(text,integer,integer,boolean)'::regprocedure)) <> '07011886e178e5f91c39804dfbd6ff43'
     or md5(pg_get_functiondef('public.tajammo_duel_unmatch(text)'::regprocedure)) <> '3427fc8c0560ba597294f24da5fb3fbd' then
    raise exception 'FAIL pre: tajammo_duel_match/unmatch الحية تغيّرت من 2026-12-23 — bot.sql وbot-rollback.sql لازم يتحدّثون أول';
  end if;
  if to_regprocedure('net.http_post(text,jsonb,jsonb,jsonb,integer)') is null then
    raise exception 'FAIL pre: pg_net (net.http_post) مو موجود';
  end if;
  if to_regclass('public.tajammo_staff') is null or to_regclass('public.tajammo_staff_settings') is null
     or not exists (select 1 from pg_trigger t where t.tgname = 'tajammo_duel_queue_notify') then
    raise exception 'FAIL pre: الخطوة ١ أو الإشعارات (push.sql) مو منطبقة';
  end if;
  if (select count(*) from _t_before) <> 10 then
    raise exception 'FAIL pre: دوال ناقصة (%)', (select count(*) from _t_before);
  end if;
  if exists (select 1 from public.tajammo_duel_queue q where q.ver = 999) then
    raise exception 'FAIL pre: أكو تذاكر بنسخة ٩٩٩ بالطابور';
  end if;
  if exists (select 1 from public.tajammo_name_banned_terms b where b.term = 'بوت') then
    raise exception 'FAIL pre: «بوت» محجوزة أصلاً';
  end if;
end $$;
create function pg_temp.ok(c boolean, msg text) returns void
language plpgsql as $$
begin
  if c is not true then raise exception 'FAIL %', msg; end if;
end $$;
create function pg_temp.u(n integer) returns uuid
language sql immutable as $$ select ('0a7e5702-0000-4000-8000-00000000000' || n)::uuid $$;
create function pg_temp.t(p text) returns text
language sql immutable as $$ select md5('bt-' || p) $$;
create function pg_temp.fn_url() returns text
language sql immutable as $$ select 'https://pajxormplmloivyankji.supabase.co/functions/v1/tajammo-duel-bot'::text $$;
create function pg_temp.put(p_k text, p_v jsonb) returns void
language plpgsql as $$
begin
  insert into _t (k, v) values (p_k, p_v) on conflict (k) do update set v = excluded.v;
end $$;
create function pg_temp.get(p_k text) returns jsonb
language plpgsql as $$
begin
  return (select x.v from _t x where x.k = p_k);
end $$;
create function pg_temp.match(p_t text, p_secs integer default 10, p_flex boolean default false,
                              p_bot boolean default null) returns jsonb
language plpgsql as $$
declare r jsonb; v_t text := pg_temp.t(p_t);
begin
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  set local role anon;
  if p_bot is null then
    r := public.tajammo_duel_match(p_ticket => v_t, p_ver => 999, p_secs => p_secs, p_flex => p_flex);
  else
    r := public.tajammo_duel_match(p_ticket => v_t, p_ver => 999, p_secs => p_secs, p_flex => p_flex, p_bot => p_bot);
  end if;
  reset role;
  return r;
end $$;
create function pg_temp.match_as(p_uid uuid, p_t text, p_bot boolean default true, p_secs integer default 10) returns jsonb
language plpgsql as $$
declare r jsonb; v_t text := pg_temp.t(p_t);
begin
  perform set_config('request.jwt.claims',
    jsonb_build_object('sub', p_uid, 'role', 'authenticated', 'is_anonymous', false)::text, true);
  set local role authenticated;
  r := public.tajammo_duel_match(v_t, 999, p_secs, false, p_bot);
  reset role;
  return r;
end $$;
create function pg_temp.unmatch(p_t text) returns jsonb
language plpgsql as $$
declare r jsonb; v_t text := pg_temp.t(p_t);
begin
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  set local role anon;
  r := public.tajammo_duel_unmatch(v_t);
  reset role;
  return r;
end $$;
create function pg_temp.wait(p_t text, p_age interval, p_bot boolean default true, p_uid uuid default null,
                             p_secs integer default 10) returns jsonb
language plpgsql as $$
declare r jsonb; v_t text := pg_temp.t(p_t);
begin
  if not exists (select 1 from public.tajammo_duel_queue q where q.ticket = v_t) then
    r := case when p_uid is null then pg_temp.match(p_t, p_secs, false, p_bot)
              else pg_temp.match_as(p_uid, p_t, p_bot, p_secs) end;
    if r->>'status' <> 'waiting' then return r; end if;
  end if;
  update public.tajammo_duel_queue q set created_at = now() - p_age where q.ticket = v_t;
  return case when p_uid is null then pg_temp.match(p_t, p_secs, false, p_bot)
              else pg_temp.match_as(p_uid, p_t, p_bot, p_secs) end;
end $$;
create function pg_temp.clear() returns void
language plpgsql as $$
begin
  delete from public.tajammo_duel_queue q where q.ver = 999;
end $$;
create function pg_temp.denied(p_role text, p_sql text) returns boolean
language plpgsql as $$
begin
  begin
    perform set_config('request.jwt.claims',
      jsonb_build_object('role', p_role, 'sub', pg_temp.u(1))::text, true);
    execute format('set local role %I', p_role);
    execute p_sql;
    raise exception 'TAJAMMO_NOT_DENIED';
  exception
    when insufficient_privilege then
      return true;
    when raise_exception then
      if sqlerrm = 'TAJAMMO_NOT_DENIED' then return false; end if;
      raise;
  end;
end $$;
create function pg_temp.net_n() returns integer
language plpgsql as $$
begin
  return (select count(*) from net.http_request_queue q where q.url in (pg_temp.fn_url(), pg_temp.fn_url() || '?'));
end $$;
create function pg_temp.net_last() returns jsonb
language plpgsql as $$
begin
  return (select jsonb_build_object('method', q.method::text, 'url', q.url, 'headers', q.headers,
                                    'timeout', q.timeout_milliseconds,
                                    'body', convert_from(q.body, 'UTF8')::jsonb)
            from net.http_request_queue q
           where q.url in (pg_temp.fn_url(), pg_temp.fn_url() || '?')
           order by q.id desc limit 1);
end $$;
insert into auth.users (id, instance_id, aud, role, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
select pg_temp.u(n), '00000000-0000-0000-0000-000000000000'::uuid, 'authenticated', 'authenticated',
       '{}'::jsonb, '{}'::jsonb, now(), now()
  from generate_series(1, 3) n;
insert into public.tajammo_staff (user_id, label, active, auto, ver)
values (pg_temp.u(3), 'فحص بوت ٣', true, true, 999);
do $$
declare r jsonb; r2 jsonb; v_t text := pg_temp.t('pre1');
begin
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  set local role anon;
  r := public.tajammo_duel_match(v_t, 999, 10, false);
  r2 := public.tajammo_duel_unmatch(v_t);
  reset role;
  perform pg_temp.ok(r = '{"status":"waiting"}'::jsonb, 'pre: match قبل: ' || r::text);
  perform pg_temp.ok(r2 = '{"status":"cancelled"}'::jsonb, 'pre: unmatch قبل: ' || r2::text);
  perform pg_temp.put('staff_set_before', (select to_jsonb(t) from public.tajammo_staff_settings t where t.id = 1));
end $$;
set local lock_timeout = '800ms';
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
revoke all on table public.tajammo_bot_settings from public, anon, authenticated;
revoke all on table public.tajammo_bot_runs     from public, anon, authenticated;
revoke all on table public.tajammo_bot_matches  from public, anon, authenticated;
do $$
declare v_t text;
begin
  foreach v_t in array array['public.tajammo_bot_runs', 'public.tajammo_bot_matches'] loop
    execute format('revoke all on sequence %s from public, anon, authenticated',
                   pg_get_serial_sequence(v_t, 'id'));
  end loop;
end
$$;
insert into public.tajammo_name_banned_terms (term, whole_word, exact)
values ('بوت', true, true)
on conflict (term) do nothing;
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
    select * into v_set from public.tajammo_bot_settings b where b.id = 1;
    if not found or not (v_set.enabled or cardinality(v_set.test_uids) > 0)
       or v_set.paused_until > now() then
      return null;
    end if;
    perform pg_advisory_xact_lock(hashtext('tajammo_duel_match'));
    select * into v_q from public.tajammo_duel_queue q where q.ticket = new.ticket for update;
    if not found or v_q.room is not null or not v_q.bot_ok or v_q.ver <> v_set.ver
       or v_q.created_at > now() - make_interval(secs => v_set.grace_secs)
       or v_q.seen_at <= now() - interval '6 seconds' then
      return null;
    end if;
    if not v_set.enabled and (v_q.uid is null or not (v_q.uid = any (v_set.test_uids))) then
      return null;
    end if;
    if exists (select 1 from public.tajammo_staff_settings t where t.id = 1 and t.claims_enabled)
       and exists (select 1 from public.tajammo_staff s
                    where s.active and s.auto and s.duty_until > now()
                      and s.seen_at > now() - interval '6 seconds'
                      and s.ver = v_q.ver
                      and not (s.room is not null and coalesce(s.playing_until > now(), false))) then
      return null;
    end if;
    if (select count(*) from public.tajammo_bot_runs r
         where r.taken_at is null
           and r.created_at <= now() - interval '20 seconds'
           and r.created_at > now() - interval '10 minutes') >= 3 then
      update public.tajammo_bot_settings b set paused_until = now() + interval '10 minutes' where b.id = 1;
      return null;
    end if;
    if (select count(*) from public.tajammo_bot_runs r
         where (r.taken_at is not null and r.taken_at > now() - interval '400 seconds')
            or (r.taken_at is null and r.created_at > now() - interval '20 seconds')) >= v_set.max_live then
      return null;
    end if;
    v_hour := date_trunc('hour', now(), 'UTC');
    if v_set.cap_hour = v_hour and v_set.cap_count >= v_set.hourly_cap then
      return null;
    end if;
    if v_set.hourly_cap = 0 or v_set.max_live = 0 then
      return null;
    end if;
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
drop function if exists public.tajammo_duel_match(text, integer, integer, boolean);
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
  perform pg_advisory_xact_lock(hashtext('tajammo_duel_match'));
  delete from public.tajammo_duel_queue
   where room is null and seen_at < now() - interval '15 seconds';
  delete from public.tajammo_duel_queue
   where matched_at < now() - interval '2 minutes';
  select * into v_me from public.tajammo_duel_queue q where q.ticket = p_ticket;
  if found and v_me.room is not null then
    return jsonb_build_object('status', 'matched', 'room', v_me.room,
                              'role', v_me.role, 'secs', v_me.secs)
           || case when v_me.opp = 'bot' then jsonb_build_object('opp', 'bot') else '{}'::jsonb end;
  end if;
  if not found then
    select count(*) into v_waiting from public.tajammo_duel_queue q where q.room is null;
    if v_waiting >= 200 then
      return jsonb_build_object('status', 'busy');
    end if;
  end if;
  if v_uid is not null and not exists (select 1 from auth.users u where u.id = v_uid) then
    v_uid := null;
  end if;
  insert into public.tajammo_duel_queue as q (ticket, ver, secs, flex, uid, bot_ok)
  values (p_ticket, p_ver, p_secs, v_flex, v_uid, v_bot)
  on conflict (ticket) do update
     set seen_at = now(), ver = excluded.ver,
         secs = excluded.secs, flex = excluded.flex, uid = excluded.uid,
         bot_ok = excluded.bot_ok
  returning q.* into v_me;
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
  if (v_me.created_at, v_me.ticket) < (v_partner.created_at, v_partner.ticket) then
    v_my_role := 'host';
  else
    v_my_role := 'guest';
  end if;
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
do $$
begin
  if exists (select 1 from pg_catalog.pg_trigger t
              where t.tgrelid = 'public.tajammo_duel_queue'::regclass and t.tgname = 'tajammo_duel_queue_bot') then
    drop trigger tajammo_duel_queue_bot on public.tajammo_duel_queue;
  end if;
end
$$;
create constraint trigger tajammo_duel_queue_bot
  after update of seen_at on public.tajammo_duel_queue
  deferrable initially deferred
  for each row
  when (new.room is null and new.bot_ok and new.created_at <= now() - interval '6 seconds')
  execute function public.tajammo_duel_bot_claim();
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
notify pgrst, 'reload schema';
set local lock_timeout = '2s';
create function pg_temp.mark() returns void
language plpgsql as $$
begin
  perform pg_temp.put('m_net', to_jsonb(pg_temp.net_n()));
  perform pg_temp.put('m_runs', to_jsonb((select count(*) from public.tajammo_bot_runs)));
  perform pg_temp.put('m_set', (select to_jsonb(b) from public.tajammo_bot_settings b where b.id = 1));
end $$;
create function pg_temp.d(p_what text) returns integer
language plpgsql as $$
begin
  return case p_what
    when 'net'  then pg_temp.net_n() - (pg_temp.get('m_net'))::text::integer
    when 'runs' then (select count(*) from public.tajammo_bot_runs)::integer - (pg_temp.get('m_runs'))::text::integer
  end;
end $$;
create function pg_temp.none(p_t text, p_msg text) returns void
language plpgsql as $$
declare v_q jsonb;
begin
  perform pg_temp.ok(pg_temp.d('runs') = 0, p_msg || ': انكتب تشغيل بوت وما لازم');
  perform pg_temp.ok(pg_temp.d('net') = 0, p_msg || ': انطلب net.http_post وما لازم');
  select to_jsonb(q) into v_q from public.tajammo_duel_queue q where q.ticket = pg_temp.t(p_t);
  perform pg_temp.ok(v_q is not null and v_q->>'room' is null and v_q->>'opp' is null,
                     p_msg || ': التذكرة: ' || coalesce(v_q::text, 'ماكو'));
  perform pg_temp.ok((select b.cap_count from public.tajammo_bot_settings b where b.id = 1)
                     = (pg_temp.get('m_set')->>'cap_count')::integer,
                     p_msg || ': عدّاد الساعة تحرّك بلا بوت');
end $$;
create function pg_temp.claimed(p_t text, p_secs integer, p_waited integer, p_msg text) returns jsonb
language plpgsql as $$
declare v_q jsonb; v_r jsonb; n jsonb;
begin
  perform pg_temp.ok(pg_temp.d('runs') = 1, p_msg || ': تشغيلات = ' || pg_temp.d('runs') || ' (لازم ١)');
  perform pg_temp.ok(pg_temp.d('net') = 1, p_msg || ': طلبات pg_net = ' || pg_temp.d('net') || ' (لازم ١)');
  select to_jsonb(q) into v_q from public.tajammo_duel_queue q where q.ticket = pg_temp.t(p_t);
  perform pg_temp.ok(v_q->>'room' ~ '^[0-9a-f]{32}$' and v_q->>'role' = 'host' and v_q->>'opp' = 'bot'
                     and (v_q->>'matched_at')::timestamptz = now() and v_q->>'uid' is null
                     and (v_q->>'secs')::integer = p_secs,
                     p_msg || ': صف الطابور: ' || coalesce(v_q::text, 'ماكو'));
  select to_jsonb(r) into v_r from public.tajammo_bot_runs r order by r.id desc limit 1;
  perform pg_temp.ok(v_r->>'room' = v_q->>'room' and (v_r->>'secs')::integer = p_secs and (v_r->>'ver')::integer = 999
                     and (v_r->>'waited_s')::integer = p_waited and v_r->>'taken_at' is null
                     and v_r->>'token' ~ '^[0-9a-f]{32}$' and (v_r->>'created_at')::timestamptz = now(),
                     p_msg || ': التشغيل: ' || coalesce(v_r::text, 'ماكو'));
  n := pg_temp.net_last();
  perform pg_temp.ok(n->'body' = jsonb_build_object('id', (v_r->>'id')::bigint, 'token', v_r->>'token'),
                     p_msg || ': جسم الطلب: ' || coalesce(n->>'body', 'null'));
  perform pg_temp.ok(n->>'method' = 'POST' and n->'headers'->>'Content-Type' = 'application/json'
                     and (n->>'timeout')::integer = 2000,
                     p_msg || ': الطلب: ' || (n - 'body')::text);
  return v_r;
end $$;
create function pg_temp.as_service(p_fn text, a jsonb) returns jsonb
language plpgsql as $$
declare r jsonb;
begin
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  set local role service_role;
  case p_fn
    when 'take' then r := public.tajammo_bot_take((a->>'id')::bigint, a->>'t');
    when 'done' then r := public.tajammo_bot_done((a->>'id')::bigint, a->>'t', a->>'o', (a->>'n')::integer,
                                                  (a->>'r')::integer, a->>'w');
  end case;
  reset role;
  return r;
end $$;
do $$
declare
  v_t text; v_f text; v_r text; v_cols text;
  v_svc_fns text[] := array['public.tajammo_bot_take(bigint,text)',
                            'public.tajammo_bot_done(bigint,text,text,integer,integer,text)'];
  v_int_fns text[] := array['public.tajammo_duel_bot_claim()', 'public.tajammo_bot_purge()'];
  v_pub_fns text[] := array['public.tajammo_duel_match(text,integer,integer,boolean,boolean)', 'public.tajammo_duel_unmatch(text)'];
  v_set public.tajammo_bot_settings%rowtype;
  v_tg record;
begin
  foreach v_t in array array['public.tajammo_bot_settings', 'public.tajammo_bot_runs', 'public.tajammo_bot_matches'] loop
    perform pg_temp.ok((select c.relrowsecurity from pg_class c where c.oid = v_t::regclass), 'T1: RLS مطفي على ' || v_t);
    perform pg_temp.ok(not exists (select 1 from pg_policy p where p.polrelid = v_t::regclass), 'T1: أكو policy على ' || v_t);
    foreach v_r in array array['anon', 'authenticated'] loop
      perform pg_temp.ok(not has_table_privilege(v_r, v_t, 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER'),
                         'T1: ' || v_r || ' عنده صلاحية على ' || v_t);
    end loop;
    perform pg_temp.ok(not exists (select 1 from pg_class c, aclexplode(c.relacl) x
                                    where c.oid = v_t::regclass and x.grantee = 0),
                       'T1: PUBLIC عنده صلاحية على ' || v_t);
    perform pg_temp.ok(obj_description(v_t::regclass, 'pg_class') is not null, 'T1: بلا comment: ' || v_t);
  end loop;
  foreach v_t in array array['public.tajammo_bot_runs', 'public.tajammo_bot_matches'] loop
    perform pg_temp.ok(not has_sequence_privilege('anon', pg_get_serial_sequence(v_t, 'id'), 'USAGE, SELECT, UPDATE')
                       and not has_sequence_privilege('authenticated', pg_get_serial_sequence(v_t, 'id'), 'USAGE, SELECT, UPDATE'),
                       'T1: صلاحية على sequence ' || v_t);
  end loop;
  perform pg_temp.ok(pg_temp.denied('anon', 'select 1 from public.tajammo_bot_settings'), 'T1: anon يقرا الإعدادات');
  perform pg_temp.ok(pg_temp.denied('authenticated', 'select 1 from public.tajammo_bot_runs'), 'T1: authenticated يقرا التشغيلات');
  perform pg_temp.ok(pg_temp.denied('authenticated', 'update public.tajammo_bot_settings set enabled = true'),
                     'T1: authenticated يشغّل البوت');
  foreach v_f in array v_pub_fns loop
    perform pg_temp.ok(has_function_privilege('anon', v_f, 'execute') and has_function_privilege('authenticated', v_f, 'execute'),
                       'T1: اللاعب ما يكدر ينادي ' || v_f);
  end loop;
  foreach v_f in array v_svc_fns loop
    perform pg_temp.ok(not has_function_privilege('anon', v_f, 'execute')
                       and not has_function_privilege('authenticated', v_f, 'execute'), 'T1: المتصفح يكدر ينادي ' || v_f);
    perform pg_temp.ok(has_function_privilege('service_role', v_f, 'execute'), 'T1: service_role ما يكدر ينادي ' || v_f);
  end loop;
  foreach v_f in array v_int_fns loop
    perform pg_temp.ok(not has_function_privilege('anon', v_f, 'execute')
                       and not has_function_privilege('authenticated', v_f, 'execute'), 'T1: المتصفح يكدر ينادي ' || v_f);
  end loop;
  foreach v_f in array v_pub_fns || v_svc_fns || v_int_fns loop
    perform pg_temp.ok(not exists (select 1 from pg_proc p, aclexplode(p.proacl) x
                                    where p.oid = v_f::regprocedure and x.grantee = 0),
                       'T1: PUBLIC يكدر ينادي ' || v_f);
    perform pg_temp.ok((select p.prosecdef and p.proconfig @> array['search_path=""']
                          from pg_proc p where p.oid = v_f::regprocedure),
                       'T1: لازم security definer و search_path فارغ: ' || v_f);
  end loop;
  perform pg_temp.ok((select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                       where n.nspname = 'public' and p.proname = 'tajammo_duel_match') = 1,
                     'T1: أكثر من tajammo_duel_match وحدة');
  perform pg_temp.ok(to_regprocedure('public.tajammo_duel_match(text,integer,integer,boolean)') is null, 'T1: القديمة بعدها موجودة');
  select * into v_set from public.tajammo_bot_settings b where b.id = 1;
  perform pg_temp.ok(not v_set.enabled and v_set.test_uids = '{}' and v_set.grace_secs = 10 and v_set.max_live = 10
                     and v_set.hourly_cap = 200 and v_set.rematch_max = 1 and v_set.ver = 1 and v_set.paused_until is null
                     and v_set.cap_hour is null and v_set.cap_count = 0,
                     'T1: الإعدادات: ' || to_jsonb(v_set)::text);
  begin
    insert into public.tajammo_bot_settings (id) values (2);
    raise exception 'FAIL T1: صف إعدادات ثاني انقبل';
  exception when check_violation then null;
  end;
  begin
    update public.tajammo_bot_settings set grace_secs = 5 where id = 1;
    raise exception 'FAIL T1: grace_secs = ٥ انقبل (أقل من مهلة الفريق)';
  exception when check_violation then null;
  end;
  select t.*, pg_get_triggerdef(t.oid) as def into v_tg
    from pg_trigger t where t.tgrelid = 'public.tajammo_duel_queue'::regclass and t.tgname = 'tajammo_duel_queue_bot';
  perform pg_temp.ok(v_tg.tgdeferrable and v_tg.tginitdeferred and v_tg.tgenabled = 'O'
                     and v_tg.tgfoid = 'public.tajammo_duel_bot_claim()'::regprocedure
                     and v_tg.def like '%AFTER UPDATE OF seen_at ON public.tajammo_duel_queue DEFERRABLE INITIALLY DEFERRED%'
                     and v_tg.def like '%new.bot_ok%' and v_tg.def like '%00:00:06%',
                     'T1: الـtrigger: ' || coalesce(v_tg.def, 'ماكو'));
  perform pg_temp.ok('tajammo_duel_queue_bot' < 'tajammo_duel_queue_notify' collate "C", 'T1: ترتيب الـtriggers');
  perform pg_temp.ok(not exists (
      select 1 from _t_before b
       where b.md5 is distinct from (select md5(pg_get_functiondef(b.fn::regprocedure)))),
    'T1: دالة تغيّرت: ' || coalesce((select string_agg(b.fn, ', ') from _t_before b
                                      where b.md5 is distinct from md5(pg_get_functiondef(b.fn::regprocedure))), ''));
  select string_agg(column_name || ':' || data_type || ':' || coalesce(column_default, '') || ':' || is_nullable,
                    ',' order by ordinal_position) into v_cols
    from information_schema.columns where table_schema = 'public' and table_name = 'tajammo_duel_queue';
  perform pg_temp.ok(v_cols = (select c.cols from _t_cols c) || ',bot_ok:boolean:false:NO,opp:text::YES',
                     'T1: أعمدة الطابور: ' || v_cols);
  begin
    insert into public.tajammo_duel_queue (ticket, ver, secs, opp) values (pg_temp.t('bad-opp'), 999, 10, 'human');
    raise exception 'FAIL T1: opp غير bot انقبل';
  exception when check_violation then null;
  end;
  perform pg_temp.ok(exists (select 1 from public.tajammo_name_banned_terms b where b.term = 'بوت' and b.whole_word and b.exact),
                     'T1: «بوت» مو محجوزة');
  perform pg_temp.ok(public.tajammo_name_problem('بوت') is not null, 'T1: اسم «بوت» يعبر الفلتر');
  perform pg_temp.ok(public.tajammo_name_problem('بوت تجمّع') is not null, 'T1: اسم «بوت تجمّع» يعبر الفلتر');
  perform pg_temp.ok(public.tajammo_name_problem('Bot') is not null, 'T1: اسم «Bot» يعبر الفلتر');
end $$;
do $$
declare r jsonb; r2 jsonb; v_t text := pg_temp.t('o1');
begin
  perform pg_temp.clear();
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  set local role anon;
  r := public.tajammo_duel_match(v_t, 999);
  reset role;
  perform pg_temp.ok(r = '{"status":"waiting"}'::jsonb, 'T2: نداء بمعاملين: ' || r::text);
  perform pg_temp.ok((select not q.bot_ok and q.opp is null and q.secs = 20 from public.tajammo_duel_queue q
                       where q.ticket = pg_temp.t('o1')), 'T2: bot_ok للنداء القديم');
  r := pg_temp.match('o2', 20, false, null);
  perform pg_temp.ok(r->>'status' = 'matched' and not r ? 'opp' and r->>'role' in ('host', 'guest')
                     and (r->>'secs')::integer = 20 and r->>'room' ~ '^[0-9a-f]{32}$',
                     'T2: نداء بـ٤ (بشر): ' || r::text);
  r2 := pg_temp.match('o1', 20, false, null);
  perform pg_temp.ok(r2->>'room' = r->>'room' and r2->>'role' <> r->>'role' and not r2 ? 'opp',
                     'T2: الطرف الثاني: ' || r2::text);
  r2 := pg_temp.unmatch('o1');
  perform pg_temp.ok(r2->>'status' = 'matched' and r2->>'room' = r->>'room' and not r2 ? 'opp', 'T2: unmatch بعد المطابقة: ' || r2::text);
  perform pg_temp.clear();
  r := pg_temp.match('n1', 10, false, true);
  perform pg_temp.ok(r = '{"status":"waiting"}'::jsonb, 'T2: p_bot أول: ' || r::text);
  perform pg_temp.ok((select q.bot_ok from public.tajammo_duel_queue q where q.ticket = pg_temp.t('n1')), 'T2: bot_ok ما انحفظ');
  r := pg_temp.match('n2', 10, false, true);
  perform pg_temp.ok(r->>'status' = 'matched' and not r ? 'opp', 'T2: جديد ويّا جديد: ' || r::text);
  perform pg_temp.ok((select bool_and(q.opp is null) from public.tajammo_duel_queue q where q.ver = 999), 'T2: opp ويّا بشر');
  perform pg_temp.clear();
  perform pg_temp.match('m1', 10, false, null);
  r := pg_temp.match('m2', 10, false, true);
  perform pg_temp.ok(r->>'status' = 'matched' and not r ? 'opp', 'T2: جديد ويّا قديم: ' || r::text);
  perform pg_temp.clear();
  perform pg_temp.match('l1', 10, false, true);
  perform pg_temp.match('l1', 10, false, false);
  perform pg_temp.ok((select not q.bot_ok from public.tajammo_duel_queue q where q.ticket = pg_temp.t('l1')), 'T2: bot_ok مو آخر قيمة');
  perform pg_temp.ok(pg_temp.match('x', 7, false, true) = '{"status":"bad_input"}'::jsonb, 'T2: secs غلط');
  perform pg_temp.ok(pg_temp.unmatch('l1') = '{"status":"cancelled"}'::jsonb, 'T2: unmatch');
  perform pg_temp.clear();
end $$;
do $$
begin
  perform pg_temp.mark();
  perform pg_temp.ok(pg_temp.wait('b1', interval '11 seconds')->>'status' = 'waiting', 'T3: wait');
end $$;
set local role anon;
set constraints public.tajammo_duel_queue_bot immediate;
reset role;
set constraints public.tajammo_duel_queue_bot deferred;
do $$ begin perform pg_temp.none('b1', 'T3 (طافي)'); end $$;
do $$
begin
  perform pg_temp.clear();
  update public.tajammo_bot_settings set enabled = true where id = 1;
  perform pg_temp.mark();
  perform pg_temp.ok(pg_temp.wait('v1', interval '11 seconds')->>'status' = 'waiting', 'T4.0: wait');
end $$;
set local role anon;
set constraints public.tajammo_duel_queue_bot immediate;
reset role;
set constraints public.tajammo_duel_queue_bot deferred;
do $$ begin perform pg_temp.none('v1', 'T4.0 (نسخة ثانية)'); end $$;
do $$
begin
  perform pg_temp.clear();
  update public.tajammo_bot_settings set ver = 999 where id = 1;
  perform pg_temp.mark();
  perform pg_temp.ok(pg_temp.wait('c1', interval '11 seconds', null)->>'status' = 'waiting', 'T4.1: wait');
end $$;
set local role anon;
set constraints public.tajammo_duel_queue_bot immediate;
reset role;
set constraints public.tajammo_duel_queue_bot deferred;
do $$ begin perform pg_temp.none('c1', 'T4.1 (بلا p_bot)'); end $$;
do $$
begin
  perform pg_temp.clear();
  perform pg_temp.mark();
  perform pg_temp.ok(pg_temp.wait('c2', interval '8 seconds')->>'status' = 'waiting', 'T4.2: wait');
end $$;
set local role anon;
set constraints public.tajammo_duel_queue_bot immediate;
reset role;
set constraints public.tajammo_duel_queue_bot deferred;
do $$ begin perform pg_temp.none('c2', 'T4.2 (٨ ثواني)'); end $$;
do $$
begin
  perform pg_temp.clear();
  perform pg_temp.mark();
  perform pg_temp.ok(pg_temp.wait('c3', interval '11 seconds')->>'status' = 'waiting', 'T4.3: wait');
end $$;
set local role anon;
set constraints public.tajammo_duel_queue_bot immediate;
reset role;
set constraints public.tajammo_duel_queue_bot deferred;
do $$
declare v_r jsonb; r jsonb; v_room text; b public.tajammo_bot_settings%rowtype;
begin
  v_r := pg_temp.claimed('c3', 10, 11, 'T4.3');
  perform pg_temp.put('run_c3', v_r);
  select * into b from public.tajammo_bot_settings x where x.id = 1;
  perform pg_temp.ok(b.cap_count = 1 and b.cap_hour = date_trunc('hour', now(), 'UTC') and b.paused_until is null,
                     'T4.3: عدّاد الساعة: ' || to_jsonb(b)::text);
  v_room := v_r->>'room';
  r := pg_temp.match('c3', 10, false, true);
  perform pg_temp.ok(r = jsonb_build_object('status', 'matched', 'room', v_room, 'role', 'host', 'secs', 10, 'opp', 'bot'),
                     'T4.3: جواب match: ' || r::text);
  r := pg_temp.unmatch('c3');
  perform pg_temp.ok(r = jsonb_build_object('status', 'matched', 'room', v_room, 'role', 'host', 'secs', 10, 'opp', 'bot'),
                     'T4.3: جواب unmatch: ' || r::text);
  perform pg_temp.mark();
  r := pg_temp.match('c4', 10, false, true);
  perform pg_temp.ok(r = '{"status":"waiting"}'::jsonb, 'T4.3: لاعب ثاني انطابق ويّا تذكرة البوت: ' || r::text);
end $$;
set local role anon;
set constraints public.tajammo_duel_queue_bot immediate;
reset role;
set constraints public.tajammo_duel_queue_bot deferred;
do $$ begin perform pg_temp.none('c4', 'T4.3 (بعد الأخذ)'); end $$;
do $$
declare r jsonb;
begin
  perform pg_temp.clear();
  perform pg_temp.mark();
  perform pg_temp.ok(pg_temp.wait('h1', interval '11 seconds')->>'status' = 'waiting', 'T4.4: wait');
  r := pg_temp.match('h2', 10, false, true);
  perform pg_temp.ok(r->>'status' = 'matched' and not r ? 'opp', 'T4.4: البشر: ' || r::text);
end $$;
set local role anon;
set constraints public.tajammo_duel_queue_bot immediate;
reset role;
set constraints public.tajammo_duel_queue_bot deferred;
do $$
begin
  perform pg_temp.ok(pg_temp.d('runs') = 0 and pg_temp.d('net') = 0, 'T4.4: البوت أخذ لاعب انطابق ويّا إنسان');
  perform pg_temp.ok((select bool_and(q.opp is null and q.room is not null) from public.tajammo_duel_queue q
                       where q.ticket in (pg_temp.t('h1'), pg_temp.t('h2'))), 'T4.4: الصفين');
end $$;
do $$
declare
  v_r jsonb := pg_temp.get('run_c3');
  v_id bigint := (v_r->>'id')::bigint;
  v_tok text := v_r->>'token';
  r jsonb; m jsonb; v_old bigint; v_late bigint; v_n integer;
begin
  perform pg_temp.ok(pg_temp.denied('anon', format('select public.tajammo_bot_take(%s, %L)', v_id, v_tok)), 'T5: anon ينادي take');
  perform pg_temp.ok(pg_temp.denied('authenticated', format('select public.tajammo_bot_take(%s, %L)', v_id, v_tok)), 'T5: authenticated ينادي take');
  perform pg_temp.ok(pg_temp.denied('anon', format('select public.tajammo_bot_done(%s, %L, %L, 1, 4, %L)', v_id, v_tok, 'played', 'bot')),
                     'T5: anon ينادي done');
  perform pg_temp.ok(pg_temp.as_service('done', jsonb_build_object('id', v_id, 't', v_tok, 'o', 'played', 'n', 1, 'r', 4, 'w', 'bot')) is null,
                     'T5: done قبل take انقبل');
  perform pg_temp.ok(pg_temp.as_service('take', jsonb_build_object('id', v_id, 't', repeat('0', 32))) is null, 'T5: take برمز غلط');
  perform pg_temp.ok(pg_temp.as_service('take', jsonb_build_object('id', v_id, 't', 'xyz')) is null, 'T5: take برمز خربان');
  r := pg_temp.as_service('take', jsonb_build_object('id', v_id, 't', v_tok));
  perform pg_temp.ok(r = jsonb_build_object('room', v_r->>'room', 'secs', 10, 'ver', 999, 'rematch_max', 1), 'T5: take: ' || coalesce(r::text, 'null'));
  perform pg_temp.ok(pg_temp.as_service('take', jsonb_build_object('id', v_id, 't', v_tok)) is null, 'T5: take مرتين');
  perform pg_temp.ok((select r2.taken_at = now() from public.tajammo_bot_runs r2 where r2.id = v_id), 'T5: taken_at');
  insert into public.tajammo_bot_runs (room, secs, ver, waited_s, created_at)
  values (md5('bt-late'), 10, 999, 12, now() - interval '21 seconds') returning id into v_late;
  perform pg_temp.ok(pg_temp.as_service('take', jsonb_build_object('id', v_late,
                       't', (select x.token from public.tajammo_bot_runs x where x.id = v_late))) is null, 'T5: take بعد ٢٠ ثانية');
  foreach m in array array[
      jsonb_build_object('id', v_id, 't', v_tok, 'o', 'won', 'n', 1, 'r', 4, 'w', 'bot'),
      jsonb_build_object('id', v_id, 't', v_tok, 'o', 'played', 'n', 5, 'r', 4, 'w', 'bot'),
      jsonb_build_object('id', v_id, 't', v_tok, 'o', 'played', 'n', 1, 'r', 8, 'w', 'bot'),
      jsonb_build_object('id', v_id, 't', v_tok, 'o', 'played', 'n', 1, 'r', 4, 'w', 'me')] loop
    perform pg_temp.ok(pg_temp.as_service('done', m) = '{"status":"bad_input"}'::jsonb, 'T5: done غلط انقبل: ' || m::text);
  end loop;
  perform pg_temp.ok(pg_temp.as_service('done', jsonb_build_object('id', v_id, 't', repeat('a', 32), 'o', 'played', 'n', 1, 'r', 4, 'w', 'bot')) is null,
                     'T5: done برمز غلط');
  select count(*) into v_n from public.tajammo_bot_matches;
  r := pg_temp.as_service('done', jsonb_build_object('id', v_id, 't', v_tok, 'o', 'played', 'n', 2, 'r', 5, 'w', 'player'));
  perform pg_temp.ok(r = '{"status":"ok"}'::jsonb, 'T5: done: ' || coalesce(r::text, 'null'));
  perform pg_temp.ok(not exists (select 1 from public.tajammo_bot_runs x where x.id = v_id), 'T5: التشغيل ما انمسح');
  select to_jsonb(x) into m from public.tajammo_bot_matches x order by x.id desc limit 1;
  perform pg_temp.ok((select count(*) from public.tajammo_bot_matches) = v_n + 1
                     and (m->>'at')::timestamptz = date_trunc('hour', now(), 'UTC') and (m->>'secs')::integer = 10
                     and (m->>'waited_s')::integer = 11 and m->>'outcome' = 'played' and (m->>'rounds')::integer = 2
                     and (m->>'bot_right')::integer = 5 and m->>'winner' = 'player',
                     'T5: سطر السجل: ' || coalesce(m::text, 'ماكو'));
  perform pg_temp.ok(pg_temp.as_service('done', jsonb_build_object('id', v_id, 't', v_tok, 'o', 'played', 'n', 1, 'r', 4, 'w', 'bot')) is null,
                     'T5: done مرتين');
  insert into public.tajammo_bot_runs (room, secs, ver, waited_s, taken_at)
  values (md5('bt-nh'), 5, 999, 10, now()) returning id into v_old;
  r := pg_temp.as_service('done', jsonb_build_object('id', v_old, 't', (select x.token from public.tajammo_bot_runs x where x.id = v_old),
                                                     'o', 'no_host', 'n', 0));
  perform pg_temp.ok(r = '{"status":"ok"}'::jsonb, 'T5: done no_host: ' || coalesce(r::text, 'null'));
  perform pg_temp.ok((select x.bot_right is null and x.winner is null and x.rounds = 0 and x.outcome = 'no_host'
                        from public.tajammo_bot_matches x order by x.id desc limit 1), 'T5: سطر no_host');
  insert into public.tajammo_bot_runs (room, secs, ver, waited_s, created_at, taken_at)
  values (md5('bt-old'), 15, 999, 20, now() - interval '11 minutes', now() - interval '11 minutes') returning id into v_old;
  select count(*) into v_n from public.tajammo_bot_matches where outcome = 'error';
  perform pg_temp.as_service('take', jsonb_build_object('id', 1, 't', repeat('0', 32)));
  perform pg_temp.ok(not exists (select 1 from public.tajammo_bot_runs x where x.id = v_old), 'T5: القديم ما انمسح');
  perform pg_temp.ok((select count(*) from public.tajammo_bot_matches where outcome = 'error') = v_n + 1, 'T5: القديم ما انكتب error');
  perform pg_temp.ok(exists (select 1 from public.tajammo_bot_runs x where x.id = v_late), 'T5: ابن ٢١ ثانية انمسح');
  delete from public.tajammo_bot_runs x where x.id = v_late;
  insert into public.tajammo_bot_matches (at, secs, waited_s, outcome) values (now() - interval '181 days', 10, 10, 'left') returning id into v_old;
  insert into public.tajammo_bot_runs (room, secs, ver, waited_s, taken_at) values (md5('bt-p'), 5, 999, 10, now()) returning id into v_late;
  perform pg_temp.as_service('done', jsonb_build_object('id', v_late, 't', (select x.token from public.tajammo_bot_runs x where x.id = v_late),
                                                        'o', 'left', 'n', 1, 'r', 3, 'w', 'bot'));
  perform pg_temp.ok(not exists (select 1 from public.tajammo_bot_matches x where x.id = v_old), 'T5: سطر عمره ١٨١ يوم بقى');
end $$;
do $$
begin
  perform pg_temp.clear();
  update public.tajammo_staff_settings set claims_enabled = true where id = 1;
  update public.tajammo_staff s set duty_until = now() + interval '1 hour', seen_at = now(), auto = true, ver = 999,
         room = null, playing_until = null where s.user_id = pg_temp.u(3);
  perform pg_temp.mark();
  perform pg_temp.ok(pg_temp.wait('s1', interval '11 seconds')->>'status' = 'waiting', 'T6.1: wait');
end $$;
set local role anon;
set constraints public.tajammo_duel_queue_bot immediate;
reset role;
set constraints public.tajammo_duel_queue_bot deferred;
do $$ begin perform pg_temp.none('s1', 'T6.1 (فريق ⚡ جاهز)'); end $$;
do $$
begin
  perform pg_temp.clear();
  update public.tajammo_staff s set room = md5('bt-staff-room'), playing_until = now() + interval '1 minute' where s.user_id = pg_temp.u(3);
  perform pg_temp.mark();
  perform pg_temp.ok(pg_temp.wait('s2', interval '12 seconds', true, null, 15)->>'status' = 'waiting', 'T6.2: wait');
end $$;
set local role anon;
set constraints public.tajammo_duel_queue_bot immediate;
reset role;
set constraints public.tajammo_duel_queue_bot deferred;
do $$ begin perform pg_temp.claimed('s2', 15, 12, 'T6.2 (العضو يلعب)'); end $$;
do $$
begin
  perform pg_temp.clear();
  update public.tajammo_staff s set room = null, playing_until = null where s.user_id = pg_temp.u(3);
  update public.tajammo_staff_settings set claims_enabled = false where id = 1;
  perform pg_temp.mark();
  perform pg_temp.ok(pg_temp.wait('s3', interval '11 seconds')->>'status' = 'waiting', 'T6.3: wait');
end $$;
set local role anon;
set constraints public.tajammo_duel_queue_bot immediate;
reset role;
set constraints public.tajammo_duel_queue_bot deferred;
do $$
begin
  perform pg_temp.claimed('s3', 10, 11, 'T6.3 (المطابقة مسدودة)');
  update public.tajammo_staff_settings t set claims_enabled = (pg_temp.get('staff_set_before')->>'claims_enabled')::boolean where t.id = 1;
  update public.tajammo_staff s set seen_at = now() - interval '1 hour', duty_until = null where s.user_id = pg_temp.u(3);
end $$;
do $$
begin
  perform pg_temp.clear();
  update public.tajammo_bot_settings set enabled = false, test_uids = array[pg_temp.u(1)] where id = 1;
  perform pg_temp.mark();
  perform pg_temp.ok(pg_temp.wait('t1', interval '11 seconds', true, pg_temp.u(1))->>'status' = 'waiting', 'T7.1: wait');
  perform pg_temp.ok((select q.uid = pg_temp.u(1) from public.tajammo_duel_queue q where q.ticket = pg_temp.t('t1')), 'T7.1: uid');
end $$;
set local role anon;
set constraints public.tajammo_duel_queue_bot immediate;
reset role;
set constraints public.tajammo_duel_queue_bot deferred;
do $$ begin perform pg_temp.claimed('t1', 10, 11, 'T7.1 (حسابي)'); end $$;
do $$
begin
  perform pg_temp.clear();
  perform pg_temp.mark();
  perform pg_temp.ok(pg_temp.wait('t2', interval '11 seconds', true, pg_temp.u(2))->>'status' = 'waiting', 'T7.2: wait');
end $$;
set local role anon;
set constraints public.tajammo_duel_queue_bot immediate;
reset role;
set constraints public.tajammo_duel_queue_bot deferred;
do $$ begin perform pg_temp.none('t2', 'T7.2 (حساب ثاني)'); end $$;
do $$
begin
  perform pg_temp.clear();
  perform pg_temp.mark();
  perform pg_temp.ok(pg_temp.wait('t3', interval '11 seconds')->>'status' = 'waiting', 'T7.3: wait');
end $$;
set local role anon;
set constraints public.tajammo_duel_queue_bot immediate;
reset role;
set constraints public.tajammo_duel_queue_bot deferred;
do $$ begin perform pg_temp.none('t3', 'T7.3 (بلا حساب)'); end $$;
do $$
declare v_live integer;
begin
  perform pg_temp.clear();
  select count(*) into v_live from public.tajammo_bot_runs r
   where (r.taken_at is not null and r.taken_at > now() - interval '400 seconds')
      or (r.taken_at is null and r.created_at > now() - interval '20 seconds');
  perform pg_temp.ok(v_live >= 1, 'T8.1: لازم أكو تشغيلات شغّالة من الخطوات اللي فاتت (' || v_live || ')');
  update public.tajammo_bot_settings set enabled = true, test_uids = '{}', max_live = v_live where id = 1;
  perform pg_temp.mark();
  perform pg_temp.ok(pg_temp.wait('l1', interval '11 seconds')->>'status' = 'waiting', 'T8.1: wait');
end $$;
set local role anon;
set constraints public.tajammo_duel_queue_bot immediate;
reset role;
set constraints public.tajammo_duel_queue_bot deferred;
do $$ begin perform pg_temp.none('l1', 'T8.1 (max_live)'); end $$;
do $$
begin
  perform pg_temp.clear();
  update public.tajammo_bot_settings set max_live = 50, hourly_cap = 7, cap_hour = date_trunc('hour', now(), 'UTC'), cap_count = 7 where id = 1;
  perform pg_temp.mark();
  perform pg_temp.ok(pg_temp.wait('l2', interval '11 seconds')->>'status' = 'waiting', 'T8.2: wait');
end $$;
set local role anon;
set constraints public.tajammo_duel_queue_bot immediate;
reset role;
set constraints public.tajammo_duel_queue_bot deferred;
do $$ begin perform pg_temp.none('l2', 'T8.2 (سقف الساعة)'); end $$;
do $$
begin
  perform pg_temp.clear();
  update public.tajammo_bot_settings set cap_hour = date_trunc('hour', now(), 'UTC') - interval '1 hour' where id = 1;
  perform pg_temp.mark();
  perform pg_temp.ok(pg_temp.wait('l3', interval '11 seconds')->>'status' = 'waiting', 'T8.3: wait');
end $$;
set local role anon;
set constraints public.tajammo_duel_queue_bot immediate;
reset role;
set constraints public.tajammo_duel_queue_bot deferred;
do $$
begin
  perform pg_temp.claimed('l3', 10, 11, 'T8.3 (ساعة جديدة)');
  perform pg_temp.ok((select b.cap_count = 1 and b.cap_hour = date_trunc('hour', now(), 'UTC') from public.tajammo_bot_settings b where b.id = 1),
                     'T8.3: العدّاد ما بدا من جديد');
end $$;
do $$
begin
  perform pg_temp.clear();
  update public.tajammo_bot_settings set hourly_cap = 0, cap_count = 0 where id = 1;
  perform pg_temp.mark();
  perform pg_temp.ok(pg_temp.wait('l4', interval '11 seconds')->>'status' = 'waiting', 'T8.4: wait');
end $$;
set local role anon;
set constraints public.tajammo_duel_queue_bot immediate;
reset role;
set constraints public.tajammo_duel_queue_bot deferred;
do $$ begin perform pg_temp.none('l4', 'T8.4 (hourly_cap = ٠)'); end $$;
do $$
begin
  perform pg_temp.clear();
  update public.tajammo_bot_settings set hourly_cap = 200 where id = 1;
  insert into public.tajammo_bot_runs (room, secs, ver, waited_s, created_at)
  select md5('bt-dead' || n), 10, 999, 11, now() - interval '30 seconds' from generate_series(1, 3) n;
  perform pg_temp.mark();
  perform pg_temp.ok(pg_temp.wait('l5', interval '11 seconds')->>'status' = 'waiting', 'T8.5: wait');
end $$;
set local role anon;
set constraints public.tajammo_duel_queue_bot immediate;
reset role;
set constraints public.tajammo_duel_queue_bot deferred;
do $$
begin
  perform pg_temp.ok(pg_temp.d('runs') = 0 and pg_temp.d('net') = 0, 'T8.5: البوت أخذ والدالة واكعة');
  perform pg_temp.ok((select b.paused_until = now() + interval '10 minutes' from public.tajammo_bot_settings b where b.id = 1),
                     'T8.5: القاطع ما وقّف');
end $$;
do $$
begin
  perform pg_temp.clear();
  delete from public.tajammo_bot_runs r where r.taken_at is null;
  perform pg_temp.mark();
  perform pg_temp.ok(pg_temp.wait('l6', interval '11 seconds')->>'status' = 'waiting', 'T8.6: wait');
end $$;
set local role anon;
set constraints public.tajammo_duel_queue_bot immediate;
reset role;
set constraints public.tajammo_duel_queue_bot deferred;
do $$ begin perform pg_temp.none('l6', 'T8.6 (موقوف)'); end $$;
do $$
begin
  perform pg_temp.clear();
  update public.tajammo_bot_settings set paused_until = null where id = 1;
  alter table public.tajammo_bot_runs add constraint tajammo_bot_runs_t9_fail check (false) not valid;
  perform pg_temp.mark();
  perform pg_temp.ok(pg_temp.wait('e1', interval '11 seconds')->>'status' = 'waiting', 'T9: wait');
end $$;
set local role anon;
set constraints public.tajammo_duel_queue_bot immediate;
reset role;
set constraints public.tajammo_duel_queue_bot deferred;
do $$
begin
  perform pg_temp.none('e1', 'T9 (خطأ ينبلع — الغرفة لازم ترجع)');
  alter table public.tajammo_bot_runs drop constraint tajammo_bot_runs_t9_fail;
  perform pg_temp.ok(pg_temp.match('e1', 10, false, true) = '{"status":"waiting"}'::jsonb, 'T9: البحث بعد الخطأ');
end $$;
do $$
begin
  perform pg_temp.clear();
  perform pg_temp.ok(not exists (select 1 from public.tajammo_duel_queue q where q.ver = 999), 'T10: تذاكر الفحص بقت');
  raise notice 'كل الفحوصات نجحت ✓';
end $$;
select 'كل الفحوصات نجحت ✓ (والمعاملة ترجع هسه — ما انحفظ شي)' as result;
rollback;
