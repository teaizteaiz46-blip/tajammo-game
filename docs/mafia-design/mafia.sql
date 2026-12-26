-- ============================ مافيا (أونلاين، كل واحد بموبايله) ============================
-- الملف ينعاد تشغيله بأمان (نفس الملف للتحديث): القناص 🎯 وزعيم المافيا 🎩 ومافيا التسكيت 🤐 انضافوا 2026-12-26. كل الجداول بلا أي صلاحية للمتصفح: القراءة والكتابة بس من الدوال تحت،
-- حتى محد يكدر يشوف دور غيره. اللاعب يتعرّف برمز عشوائي بجهازه (ينحفظ هنا بصمته بس).
-- المراحل ما تحتاج cron: تتحرك لمن أي لاعب يسأل عن الحالة (tajammo_mafia_state).
begin;

create table if not exists public.tajammo_mafia_settings (
  id               smallint primary key default 1 check (id = 1),
  enabled          boolean not null default true,
  creates_per_hour integer not null default 400
);
insert into public.tajammo_mafia_settings (id) values (1) on conflict do nothing;

create table if not exists public.tajammo_mafia_rooms (
  id         bigint generated always as identity primary key,
  code       text not null unique check (code ~ '^[1-9][0-9]{4}$'),
  phase      text not null default 'lobby'
             check (phase in ('lobby','role','night','dawn','day','vote','verdict','end')),
  rev        integer not null default 1,          -- يزيد بكل مرحلة: ضغطة قديمة ما تنحسب على مرحلة جديدة
  game_no    integer not null default 0,
  round      integer not null default 0,
  deadline   timestamptz,
  mafia_n    smallint not null default 1,
  police_n   smallint not null default 1,
  nurse_n    smallint not null default 1,
  sniper_n   smallint not null default 0,
  day_secs   smallint not null default 180,
  result     jsonb,                               -- نتيجة الليل أو التصويت (اللي يشوفها الكل)
  winner     text check (winner in ('mafia','town')),
  says       jsonb not null default '[]',         -- جمل النقاش الجاهزة: {n, by, k, to} (رقم الجملة، بلا نص)
  created_at timestamptz not null default now(),
  touched_at timestamptz not null default now()
);
create index if not exists tajammo_mafia_rooms_touched on public.tajammo_mafia_rooms (touched_at);
create index if not exists tajammo_mafia_rooms_created on public.tajammo_mafia_rooms (created_at);

create table if not exists public.tajammo_mafia_players (
  id         bigint generated always as identity primary key,
  room_id    bigint not null references public.tajammo_mafia_rooms(id) on delete cascade,
  token_hash text not null,
  name       text not null,
  is_host    boolean not null default false,
  role       text check (role in ('mafia','police','nurse','sniper','citizen')),
  alive      boolean not null default true,
  gone       boolean not null default false,      -- طلع بنص اللعبة
  acted      boolean not null default false,      -- خلص شغله بهالمرحلة
  pick       bigint,                              -- اختياره (null = ولا واحد)
  last_save  bigint,                              -- الممرض: منو حمى الليلة اللي فاتت
  notes      jsonb not null default '[]',         -- الشرطي: نتايج كشفه. القناص: نتايج طلقاته
  v          smallint not null default 1,         -- نسخة اللعبة بجهازه: ١ = 3.9 (ما تعرف القناص)، ٢ = تعرفه
  seen_at    timestamptz not null default now(),
  said_at    timestamptz,
  unique (room_id, token_hash)
);

-- للقواعد اللي بيها الجداول من 3.9: القناص، والزعيم والتسكيت.
-- role يبقى 'mafia' للكل (الفوز والشرطي والقناص ما يتغيّرون)؛ الشغل بعمودين: boss يقرر منو يطلع، muter يسكّت
alter table public.tajammo_mafia_rooms   add column if not exists mute_on boolean not null default false;  -- مافيا وحدة: يسكّت هم؟
alter table public.tajammo_mafia_rooms   add column if not exists jobs    boolean not null default false;  -- هاي اللعبة بيها زعيم
alter table public.tajammo_mafia_players add column if not exists boss    boolean not null default false;
alter table public.tajammo_mafia_players add column if not exists muter   boolean not null default false;
alter table public.tajammo_mafia_players add column if not exists pick2   bigint;                          -- منو يسكّت
alter table public.tajammo_mafia_players add column if not exists muted   boolean not null default false;  -- ساكت بنقاش هاليوم
alter table public.tajammo_mafia_rooms   add column if not exists sniper_n smallint not null default 0;
alter table public.tajammo_mafia_players add column if not exists v smallint not null default 1;
alter table public.tajammo_mafia_players drop constraint if exists tajammo_mafia_players_role_check;
alter table public.tajammo_mafia_players add constraint tajammo_mafia_players_role_check
  check (role in ('mafia','police','nurse','sniper','citizen'));
-- نفس الدوال بمعامل زايد (p_v، p_mute): القديمات لازم يروحن وإلا النداء يصير غامض
drop function if exists public.tajammo_mafia_create(text, text), public.tajammo_mafia_join(text, text, text),
                        public.tajammo_mafia_act(text, text, integer, bigint);

create table if not exists public.tajammo_mafia_reports (
  id         bigint generated always as identity primary key,
  name       text not null,
  room_code  text not null,
  reporter   text not null,                       -- بصمة رمز المبلّغ
  created_at timestamptz not null default now(),
  unique (room_code, reporter, name)
);

alter table public.tajammo_mafia_settings enable row level security;
alter table public.tajammo_mafia_rooms    enable row level security;
alter table public.tajammo_mafia_players  enable row level security;
alter table public.tajammo_mafia_reports  enable row level security;
revoke all on public.tajammo_mafia_settings, public.tajammo_mafia_rooms,
              public.tajammo_mafia_players, public.tajammo_mafia_reports from public, anon, authenticated;

-- ---------------- أدوات داخلية ----------------
create or replace function public.tajammo_mafia_hash(p text) returns text
language sql immutable set search_path to '' as $$
  select case when p ~ '^[0-9a-f]{64}$'
              then encode(sha256(convert_to(p, 'UTF8')), 'hex') end
$$;

create or replace function public.tajammo_mafia_enter(p_room bigint, p_phase text, p_secs integer) returns void
language plpgsql set search_path to '' as $$
begin
  update public.tajammo_mafia_players set acted = false, pick = null, pick2 = null,
         muted = muted and p_phase in ('dawn', 'day', 'vote') where room_id = p_room;
  update public.tajammo_mafia_rooms
     set phase = p_phase, rev = rev + 1, touched_at = now(),
         says = case when p_phase = 'vote' then says else '[]' end,
         deadline = case when p_secs is null then null else now() + make_interval(secs => p_secs) end
   where id = p_room;
end $$;

-- المافيا انتهت = فاز المواطنين؛ المافيا صارت بگد الباقين = فازت
create or replace function public.tajammo_mafia_win(p_room bigint) returns text
language sql stable set search_path to '' as $$
  select case when count(*) filter (where role = 'mafia') = 0 then 'town'
              when count(*) filter (where role = 'mafia') >= count(*) filter (where role <> 'mafia') then 'mafia' end
    from public.tajammo_mafia_players where room_id = p_room and alive
$$;

-- الزعيم طلع: واحد من جماعته يصير زعيم (مافيا التسكيت آخر خيار — وإذا بقى وحده يسوي الاثنين)
create or replace function public.tajammo_mafia_heir(p_room bigint) returns void
language plpgsql set search_path to '' as $$
begin
  if (select jobs from public.tajammo_mafia_rooms where id = p_room)
     and not exists (select 1 from public.tajammo_mafia_players where room_id = p_room and alive and boss) then
    update public.tajammo_mafia_players set boss = true, acted = acted and pick is not null
     where id = (select id from public.tajammo_mafia_players where room_id = p_room and alive and role = 'mafia'
                  order by muter, id limit 1);
  end if;
end $$;

create or replace function public.tajammo_mafia_finish(p_room bigint, p_winner text) returns void
language plpgsql set search_path to '' as $$
begin
  perform public.tajammo_mafia_enter(p_room, 'end', null);
  update public.tajammo_mafia_rooms set winner = p_winner where id = p_room;
end $$;

create or replace function public.tajammo_mafia_advance(p_room bigint) returns void
language plpgsql set search_path to '' as $$
declare
  r        public.tajammo_mafia_rooms%rowtype;
  v_target bigint;
  v_saved  boolean := false;
  v_top    integer;
  v_ties   integer;
  v_out    public.tajammo_mafia_players%rowtype;
  v_win    text;
  v_votes  jsonb;
  v_sn     public.tajammo_mafia_players%rowtype;
  v_hit    boolean;
  v_shot   jsonb;
  v_mute   bigint;
begin
  select * into r from public.tajammo_mafia_rooms where id = p_room;
  if r.phase = 'role' then
    update public.tajammo_mafia_rooms set round = 1, result = null where id = p_room;
    perform public.tajammo_mafia_enter(p_room, 'night', 60);

  elsif r.phase = 'night' then
    -- المافيا: قرار الزعيم. ماكو زعيم أو ما اختار: الأكثر اختياراً؛ تعادل = عشوائي بينهم
    select p.pick into v_target from public.tajammo_mafia_players p
     where p.room_id = p_room and p.alive and p.boss limit 1;
    select pick2 into v_mute from public.tajammo_mafia_players where room_id = p_room and alive and muter limit 1;
    if v_target is null then select p.pick into v_target from public.tajammo_mafia_players p
     where p.room_id = p_room and p.alive and p.role = 'mafia' and p.pick is not null
     group by p.pick order by count(*) desc, random() limit 1; end if;
    if v_target is not null then
      v_saved := exists (select 1 from public.tajammo_mafia_players p
                          where p.room_id = p_room and p.alive and p.role = 'nurse' and p.pick = v_target);
    end if;
    update public.tajammo_mafia_players set last_save = pick
     where room_id = p_room and alive and role = 'nurse';
    update public.tajammo_mafia_players p
       set notes = p.notes || jsonb_build_object('round', r.round, 'name', t.name, 'mafia', t.role = 'mafia')
      from public.tajammo_mafia_players t
     where p.room_id = p_room and p.alive and p.role = 'police' and t.id = p.pick;
    -- القناص (كلشي بالليل يصير بنفس الوقت، فطلقته تنحسب حتى لو المافيا طلّعته): أصاب مافيا = المافيا يطلع
    -- وترجعله طلقة. أخطأ = هو يطلع واللي صوّب عليه يبقى. الممرض يحمي من المافيا بس. pick = null: أجّلها
    select * into v_sn from public.tajammo_mafia_players
     where room_id = p_room and alive and role = 'sniper' and pick is not null limit 1;
    if v_sn.id is not null then
      select t.role = 'mafia' into v_hit from public.tajammo_mafia_players t where t.id = v_sn.pick;
      update public.tajammo_mafia_players p
         set notes = p.notes || jsonb_build_object('round', r.round, 'name', t.name, 'mafia', v_hit)
        from public.tajammo_mafia_players t where p.id = v_sn.id and t.id = v_sn.pick;
    end if;
    if v_target is not null and not v_saved then
      update public.tajammo_mafia_players set alive = false
       where id = v_target and alive returning * into v_out;
    end if;
    if v_sn.id is not null then
      update public.tajammo_mafia_players set alive = false
       where id = case when v_hit then v_sn.pick else v_sn.id end and alive;
      -- أخطأ والمافيا طلّعته بنفس الليلة: ينكال مرة وحدة (المافيا). وما نكول على منو صوّب — هذا يكشف إنه بريء
      if found then
        v_shot := jsonb_build_object('hit', v_hit, 'out', case when v_hit then v_sn.pick else v_sn.id end);
      end if;
    end if;
    update public.tajammo_mafia_players set muted = true where id = v_mute and alive;
    if not found then v_mute := null; end if;
    perform public.tajammo_mafia_heir(p_room);
    update public.tajammo_mafia_rooms
       set result = jsonb_build_object('kind', 'night', 'out', v_out.id, 'role', v_out.role, 'saved', v_saved, 'shot', v_shot, 'mute', v_mute)
     where id = p_room;
    v_win := public.tajammo_mafia_win(p_room);
    if v_win is not null then perform public.tajammo_mafia_finish(p_room, v_win);
    else perform public.tajammo_mafia_enter(p_room, 'dawn', 12); end if;

  elsif r.phase = 'dawn' then
    perform public.tajammo_mafia_enter(p_room, 'day', r.day_secs);

  elsif r.phase = 'day' then
    perform public.tajammo_mafia_enter(p_room, 'vote', 60);

  elsif r.phase = 'vote' then
    -- «ولا واحد» ينحسب صوت هم: لازم الشخص ياخذ أكثر من غيره ومن «ولا واحد»
    select max(c), count(*) filter (where c = m) into v_top, v_ties
      from (select count(*) c, max(count(*)) over () m from public.tajammo_mafia_players
             where room_id = p_room and alive and acted group by pick) x;
    if v_ties = 1 then
      select pick into v_target from public.tajammo_mafia_players
       where room_id = p_room and alive and acted group by pick having count(*) = v_top;
    end if;
    select coalesce(jsonb_agg(jsonb_build_object('by', id, 'to', pick) order by id), '[]') into v_votes
      from public.tajammo_mafia_players where room_id = p_room and alive and acted;
    if v_target is not null then
      update public.tajammo_mafia_players set alive = false
       where id = v_target and alive returning * into v_out;
    end if;
    perform public.tajammo_mafia_heir(p_room);
    update public.tajammo_mafia_rooms
       set result = jsonb_build_object('kind', 'vote', 'out', v_out.id, 'role', v_out.role,
                                       'tie', coalesce(v_ties, 0) > 1, 'votes', v_votes)
     where id = p_room;
    v_win := public.tajammo_mafia_win(p_room);
    if v_win is not null then perform public.tajammo_mafia_finish(p_room, v_win);
    else perform public.tajammo_mafia_enter(p_room, 'verdict', 12); end if;

  elsif r.phase = 'verdict' then
    update public.tajammo_mafia_rooms set round = round + 1, result = null where id = p_room;
    perform public.tajammo_mafia_enter(p_room, 'night', 60);
  end if;
end $$;

-- ينادى والغرفة مقفولة: الكيم ماستر اختفى؟ ننقل الدور. الوقت خلص أو الكل خلص؟ المرحلة الجاية
create or replace function public.tajammo_mafia_tick(p_room bigint) returns void
language plpgsql set search_path to '' as $$
declare
  r     public.tajammo_mafia_rooms%rowtype;
  v_new bigint;
begin
  if not exists (select 1 from public.tajammo_mafia_players
                  where room_id = p_room and is_host and not gone and seen_at > now() - interval '45 seconds') then
    select id into v_new from public.tajammo_mafia_players
     where room_id = p_room and not gone and seen_at > now() - interval '15 seconds' order by id limit 1;
    if v_new is not null then
      update public.tajammo_mafia_players set is_host = (id = v_new) where room_id = p_room;
    end if;
  end if;
  select * into r from public.tajammo_mafia_rooms where id = p_room;
  if (r.deadline is not null and r.deadline <= now())
     or (r.phase in ('role', 'night', 'vote') and not exists (
           select 1 from public.tajammo_mafia_players where room_id = p_room and alive and not acted)) then
    perform public.tajammo_mafia_advance(p_room);
  end if;
end $$;

-- اللي يشوفه هذا اللاعب بس. دور غيره يطلع بحالات: طلع من اللعبة، اللعبة خلصت، أو الاثنين مافيا
create or replace function public.tajammo_mafia_view(p_room bigint, p_me bigint) returns jsonb
language plpgsql stable set search_path to '' as $$
declare
  r  public.tajammo_mafia_rooms%rowtype;
  me public.tajammo_mafia_players%rowtype;
begin
  select * into r  from public.tajammo_mafia_rooms where id = p_room;
  select * into me from public.tajammo_mafia_players where id = p_me;
  return jsonb_build_object(
    'status', 'ok', 'code', r.code, 'phase', r.phase, 'rev', r.rev, 'game', r.game_no, 'round', r.round,
    'left_ms', case when r.deadline is null then null
                    else greatest(0, floor(extract(epoch from r.deadline - now()) * 1000))::bigint end,
    'mafia_n', r.mafia_n, 'police_n', r.police_n, 'nurse_n', r.nurse_n, 'sniper_n', r.sniper_n, 'mute_on', r.mute_on, 'day_secs', r.day_secs,
    'result', case when r.phase in ('dawn', 'day', 'vote', 'verdict', 'end') then r.result end,
    'winner', case when r.phase = 'end' then r.winner end,
    'says', case when r.phase in ('day', 'vote') then r.says else '[]' end,
    'done', (select count(*) from public.tajammo_mafia_players where room_id = p_room and alive and acted),
    'alive', (select count(*) from public.tajammo_mafia_players where room_id = p_room and alive),
    'me', jsonb_build_object('id', me.id, 'name', me.name, 'host', me.is_host, 'alive', me.alive,
            'role', case when r.phase <> 'lobby' then me.role end, 'acted', me.acted, 'pick', me.pick, 'pick2', me.pick2,
            'boss', r.phase <> 'lobby' and me.boss, 'muter', r.phase <> 'lobby' and me.muter, 'muted', me.muted,
            'last_save', me.last_save, 'notes', me.notes),
    'players', (select coalesce(jsonb_agg(jsonb_build_object(
                  'id', p.id, 'name', p.name, 'host', p.is_host, 'alive', p.alive, 'gone', p.gone,
                  'old', r.phase = 'lobby' and p.v < 2,
                  'role', case when r.phase = 'end' or (r.phase <> 'lobby' and not p.alive)
                                 or (r.phase <> 'lobby' and me.role = 'mafia' and p.role = 'mafia') then p.role end,
                  'muted', p.muted,
                  'job', case when r.phase = 'end' or (r.phase <> 'lobby' and me.role = 'mafia' and p.role = 'mafia')
                              then case when p.boss and p.muter then 'both' when p.boss then 'boss' when p.muter then 'mute' end end,
                  'mmute', case when r.phase = 'night' and me.alive and me.role = 'mafia' and p.muter and p.alive then p.pick2 end,
                  'mpick', case when r.phase = 'night' and me.alive and me.role = 'mafia'
                                 and p.role = 'mafia' and p.alive then p.pick end
                ) order by p.id), '[]')
                from public.tajammo_mafia_players p where p.room_id = p_room));
end $$;

-- يلگي اللاعب ويقفل غرفته. null = الغرفة راحت أو انشال منها
create or replace function public.tajammo_mafia_auth(p_code text, p_token text) returns public.tajammo_mafia_players
language plpgsql set search_path to '' as $$
declare
  v_room bigint;
  me     public.tajammo_mafia_players%rowtype;
begin
  select id into v_room from public.tajammo_mafia_rooms where code = p_code for update;
  if v_room is null then return null; end if;
  update public.tajammo_mafia_players set seen_at = now()
   where room_id = v_room and token_hash = public.tajammo_mafia_hash(p_token) and not gone
   returning * into me;
  if me.id is null then return null; end if;
  return me;
end $$;

-- ---------------- الدوال اللي يناديها التطبيق ----------------
create or replace function public.tajammo_mafia_create(p_name text, p_token text, p_v integer default 1) returns jsonb
language plpgsql security definer set search_path to '' as $$
declare
  v_set  public.tajammo_mafia_settings%rowtype;
  v_hash text := public.tajammo_mafia_hash(p_token);
  v_name text := public.tajammo_name_clean(p_name);
  v_bad  text;
  v_room bigint;
  v_me   bigint;
  v_code text;
  v_try  integer := 0;
begin
  select * into v_set from public.tajammo_mafia_settings where id = 1;
  if not coalesce(v_set.enabled, false) then return jsonb_build_object('status', 'busy'); end if;
  if v_hash is null then return jsonb_build_object('status', 'bad_input'); end if;
  v_bad := public.tajammo_name_problem(p_name);
  if v_bad is not null then return jsonb_build_object('status', lower(v_bad)); end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('tajammo_mafia_create', 0));
  perform public.tajammo_mafia_cleanup();
  if (select count(*) from public.tajammo_mafia_rooms where created_at > now() - interval '1 hour')
     >= v_set.creates_per_hour then
    return jsonb_build_object('status', 'rate_limited');
  end if;
  loop
    v_try := v_try + 1;
    if v_try > 30 then return jsonb_build_object('status', 'busy'); end if;
    v_code := (10000 + floor(random() * 90000)::integer)::text;
    insert into public.tajammo_mafia_rooms (code) values (v_code) on conflict (code) do nothing returning id into v_room;
    exit when v_room is not null;
  end loop;
  insert into public.tajammo_mafia_players (room_id, token_hash, name, is_host, v)
  values (v_room, v_hash, v_name, true, case when p_v >= 2 then 2 else 1 end) returning id into v_me;
  return public.tajammo_mafia_view(v_room, v_me);
end $$;

create or replace function public.tajammo_mafia_join(p_code text, p_name text, p_token text, p_v integer default 1) returns jsonb
language plpgsql security definer set search_path to '' as $$
declare
  r      public.tajammo_mafia_rooms%rowtype;
  me     public.tajammo_mafia_players%rowtype;
  v_hash text := public.tajammo_mafia_hash(p_token);
  v_name text := public.tajammo_name_clean(p_name);
  v_bad  text;
  v_me   bigint;
begin
  if not coalesce((select enabled from public.tajammo_mafia_settings where id = 1), false) then
    return jsonb_build_object('status', 'busy');
  end if;
  if v_hash is null or p_code is null or p_code !~ '^[1-9][0-9]{4}$' then
    return jsonb_build_object('status', 'bad_input');
  end if;
  v_bad := public.tajammo_name_problem(p_name);
  if v_bad is not null then return jsonb_build_object('status', lower(v_bad)); end if;
  -- هو أصلاً بالغرفة (رجع): يكمل من مكانه
  me := public.tajammo_mafia_auth(p_code, p_token);
  if me.id is not null then
    -- حدّث التطبيق ورجع بنفس الرمز
    update public.tajammo_mafia_players set v = greatest(v, case when p_v >= 2 then 2 else 1 end) where id = me.id;
    return public.tajammo_mafia_view(me.room_id, me.id);
  end if;
  select * into r from public.tajammo_mafia_rooms where code = p_code for update;
  if r.id is null then return jsonb_build_object('status', 'not_found'); end if;
  if r.phase not in ('lobby') then return jsonb_build_object('status', 'started'); end if;
  if (select count(*) from public.tajammo_mafia_players where room_id = r.id) >= 15 then
    return jsonb_build_object('status', 'full');
  end if;
  if exists (select 1 from public.tajammo_mafia_players where room_id = r.id and lower(name) = lower(v_name)) then
    return jsonb_build_object('status', 'name_taken');
  end if;
  insert into public.tajammo_mafia_players (room_id, token_hash, name, v)
  values (r.id, v_hash, v_name, case when p_v >= 2 then 2 else 1 end) returning id into v_me;
  update public.tajammo_mafia_rooms set touched_at = now() where id = r.id;
  return public.tajammo_mafia_view(r.id, v_me);
end $$;

create or replace function public.tajammo_mafia_state(p_code text, p_token text) returns jsonb
language plpgsql security definer set search_path to '' as $$
declare me public.tajammo_mafia_players%rowtype;
begin
  me := public.tajammo_mafia_auth(p_code, p_token);
  if me.id is null then return jsonb_build_object('status', 'not_found'); end if;
  perform public.tajammo_mafia_tick(me.room_id);
  return public.tajammo_mafia_view(me.room_id, me.id);
end $$;

-- اختيار اللاعب بالمرحلة. p_pick = null: «ولا واحد» (التصويت) أو «أجّل الطلقة» (القناص) أو «شفت دوري»
create or replace function public.tajammo_mafia_act(p_code text, p_token text, p_rev integer, p_pick bigint, p_mute bigint default null) returns jsonb
language plpgsql security definer set search_path to '' as $$
declare
  me public.tajammo_mafia_players%rowtype;
  r  public.tajammo_mafia_rooms%rowtype;
  t  public.tajammo_mafia_players%rowtype;
begin
  me := public.tajammo_mafia_auth(p_code, p_token);
  if me.id is null then return jsonb_build_object('status', 'not_found'); end if;
  perform public.tajammo_mafia_tick(me.room_id);
  select * into r  from public.tajammo_mafia_rooms where id = me.room_id;
  select * into me from public.tajammo_mafia_players where id = me.id;
  if r.rev is distinct from p_rev or not me.alive or r.phase not in ('role', 'night', 'vote') then
    return public.tajammo_mafia_view(me.room_id, me.id);      -- متأخر: نرجّع الحالة الجديدة بلا ما نحسبها
  end if;
  if r.phase = 'role' then
    p_pick := null;
  elsif p_pick is not null then
    select * into t from public.tajammo_mafia_players where id = p_pick and room_id = me.room_id and alive;
    if t.id is null
       or (r.phase = 'vote' and t.id = me.id)
       or (r.phase = 'night' and me.role = 'mafia' and t.role = 'mafia')
       or (r.phase = 'night' and me.role in ('police', 'sniper', 'citizen') and t.id = me.id)
       or (r.phase = 'night' and me.role = 'nurse' and t.id = me.last_save) then
      return jsonb_build_object('status', 'bad_pick');
    end if;
  elsif r.phase = 'night' and me.role <> 'sniper' and not (me.muter and not me.boss) then   -- مافيا التسكيت: الاقتراح اختياري
    return jsonb_build_object('status', 'bad_pick');
  end if;
  if not (r.phase = 'night' and me.muter) then p_mute := null; end if;
  -- يسكّت أي واحد باللعبة، حتى نفسه أو صاحبه
  if p_mute is not null and not exists (
       select 1 from public.tajammo_mafia_players where id = p_mute and room_id = me.room_id and alive) then
    return jsonb_build_object('status', 'bad_pick');
  end if;
  update public.tajammo_mafia_players set acted = true, pick = p_pick, pick2 = p_mute where id = me.id;
  perform public.tajammo_mafia_tick(me.room_id);
  return public.tajammo_mafia_view(me.room_id, me.id);
end $$;

-- جملة جاهزة وقت النقاش (رقم بس — النص بالتطبيق، فماكو كتابة حرة). ١..١٩ عن لاعب، ٢٠..٣٩ عامة
create or replace function public.tajammo_mafia_say(p_code text, p_token text, p_k integer, p_to bigint) returns jsonb
language plpgsql security definer set search_path to '' as $$
declare
  me public.tajammo_mafia_players%rowtype;
  r  public.tajammo_mafia_rooms%rowtype;
begin
  me := public.tajammo_mafia_auth(p_code, p_token);
  if me.id is null then return jsonb_build_object('status', 'not_found'); end if;
  perform public.tajammo_mafia_tick(me.room_id);
  select * into r  from public.tajammo_mafia_rooms where id = me.room_id;
  select * into me from public.tajammo_mafia_players where id = me.id;
  if r.phase <> 'day' or not me.alive then return public.tajammo_mafia_view(r.id, me.id); end if;
  if me.muted then return jsonb_build_object('status', 'muted'); end if;
  if p_k is null or p_k not between 1 and 39 or (p_k < 20) <> (p_to is not null)
     or (p_to is not null and (p_to = me.id or not exists (
           select 1 from public.tajammo_mafia_players where id = p_to and room_id = r.id and alive))) then
    return jsonb_build_object('status', 'bad_input');
  end if;
  if me.said_at > now() - interval '1.5 seconds' then return jsonb_build_object('status', 'too_fast'); end if;
  update public.tajammo_mafia_players set said_at = now() where id = me.id;
  -- آخر ٤٠ جملة
  update public.tajammo_mafia_rooms
     set says = (case when jsonb_array_length(says) >= 40 then says - 0 else says end)
                || jsonb_build_object('n', coalesce((says->-1->>'n')::integer, 0) + 1, 'by', me.id, 'k', p_k, 'to', p_to)
   where id = r.id;
  return public.tajammo_mafia_view(r.id, me.id);
end $$;

-- أزرار الكيم ماستر: settings | start | next | again | kick
create or replace function public.tajammo_mafia_host(p_code text, p_token text, p_do text, p_args jsonb default '{}') returns jsonb
language plpgsql security definer set search_path to '' as $$
declare
  me  public.tajammo_mafia_players%rowtype;
  r   public.tajammo_mafia_rooms%rowtype;
  n   integer;
  m   integer; po integer; nu integer; sn integer; d integer; mu boolean;
  v_jobs boolean;
begin
  me := public.tajammo_mafia_auth(p_code, p_token);
  if me.id is null then return jsonb_build_object('status', 'not_found'); end if;
  if not me.is_host then return jsonb_build_object('status', 'not_host'); end if;
  select * into r from public.tajammo_mafia_rooms where id = me.room_id;
  select count(*) into n from public.tajammo_mafia_players where room_id = r.id;

  if p_do = 'settings' and r.phase = 'lobby' then
    begin
      m := (p_args->>'mafia')::integer; po := (p_args->>'police')::integer;
      nu := (p_args->>'nurse')::integer; d := (p_args->>'day')::integer;
      sn := coalesce((p_args->>'sniper')::integer, 0);         -- 3.9 ما ترسله
      mu := coalesce((p_args->>'mute')::boolean, false);
    exception when others then return jsonb_build_object('status', 'bad_input'); end;
    if m is null or po is null or nu is null or d is null
       or m not between 1 and 7 or po not between 0 and 3 or nu not between 0 and 3 or sn not between 0 and 1
       or d not in (60, 120, 180, 300) then
      return jsonb_build_object('status', 'bad_input');
    end if;
    update public.tajammo_mafia_rooms set mafia_n = m, police_n = po, nurse_n = nu, sniper_n = sn, mute_on = mu, day_secs = d, touched_at = now()
     where id = r.id;

  elsif p_do = 'kick' and r.phase = 'lobby' then
    delete from public.tajammo_mafia_players
     where room_id = r.id and not is_host and id = case when p_args->>'id' ~ '^[0-9]{1,18}$' then (p_args->>'id')::bigint end;

  elsif p_do = 'start' and r.phase = 'lobby' then
    if n < 4 then return jsonb_build_object('status', 'few_players'); end if;
    if r.mafia_n * 2 >= n or r.mafia_n + r.police_n + r.nurse_n + r.sniper_n > n then
      return jsonb_build_object('status', 'bad_roles');
    end if;
    -- تطبيق 3.9 ما يعرف القناص وشاشته تخرب: ما نبدي ويّاه
    if r.sniper_n > 0 and exists (select 1 from public.tajammo_mafia_players where room_id = r.id and v < 2) then
      return jsonb_build_object('status', 'old_app');
    end if;
    with s as (select id, row_number() over (order by gen_random_uuid()) i
                 from public.tajammo_mafia_players where room_id = r.id)
    update public.tajammo_mafia_players p
       set alive = true, gone = false, last_save = null, notes = '[]', boss = false, muter = false, muted = false,
           role = case when s.i <= r.mafia_n then 'mafia'
                       when s.i <= r.mafia_n + r.police_n then 'police'
                       when s.i <= r.mafia_n + r.police_n + r.nurse_n then 'nurse'
                       when s.i <= r.mafia_n + r.police_n + r.nurse_n + r.sniper_n then 'sniper' else 'citizen' end
      from s where s.id = p.id;
    -- مافيتين أو أكثر: زعيم ومافيا تسكيت. وحدة: يسوي الاثنين إذا الكيم ماستر اختار التسكيت.
    -- أكو جهاز 3.9 (ما يعرفهم): نلعبها مثل قبل، بلا زعيم ولا تسكيت
    v_jobs := (r.mafia_n >= 2 or r.mute_on)
              and not exists (select 1 from public.tajammo_mafia_players where room_id = r.id and v < 2);
    if v_jobs then
      with x as (select id, row_number() over (order by gen_random_uuid()) i
                   from public.tajammo_mafia_players where room_id = r.id and role = 'mafia')
      update public.tajammo_mafia_players p set boss = x.i = 1, muter = x.i = case when r.mafia_n >= 2 then 2 else 1 end
        from x where x.id = p.id;
    end if;
    update public.tajammo_mafia_rooms set jobs = v_jobs, round = 0, game_no = game_no + 1, winner = null, result = null where id = r.id;
    perform public.tajammo_mafia_enter(r.id, 'role', 60);

  elsif p_do = 'next' and r.phase in ('role', 'night', 'dawn', 'day', 'vote', 'verdict') then
    -- ضغطتين ورا بعض ما تطفر مرحلة
    if (p_args->>'rev') is not distinct from r.rev::text then perform public.tajammo_mafia_advance(r.id); end if;

  elsif p_do = 'again' and r.phase = 'end' then
    delete from public.tajammo_mafia_players where room_id = r.id and gone;
    update public.tajammo_mafia_players set role = null, alive = true, last_save = null, notes = '[]',
           boss = false, muter = false, muted = false where room_id = r.id;
    update public.tajammo_mafia_rooms set round = 0, winner = null, result = null where id = r.id;
    perform public.tajammo_mafia_enter(r.id, 'lobby', null);
  end if;
  return public.tajammo_mafia_view(r.id, me.id);
end $$;

create or replace function public.tajammo_mafia_leave(p_code text, p_token text) returns jsonb
language plpgsql security definer set search_path to '' as $$
declare
  me    public.tajammo_mafia_players%rowtype;
  r     public.tajammo_mafia_rooms%rowtype;
  v_win text;
begin
  me := public.tajammo_mafia_auth(p_code, p_token);
  if me.id is null then return jsonb_build_object('status', 'ok'); end if;
  select * into r from public.tajammo_mafia_rooms where id = me.room_id;
  if r.phase = 'lobby' then
    delete from public.tajammo_mafia_players where id = me.id;
  else
    update public.tajammo_mafia_players set gone = true, alive = (alive and r.phase = 'end'), is_host = false where id = me.id;
  end if;
  if not exists (select 1 from public.tajammo_mafia_players where room_id = r.id and not gone) then
    delete from public.tajammo_mafia_rooms where id = r.id;
    return jsonb_build_object('status', 'ok');
  end if;
  if me.is_host then
    update public.tajammo_mafia_players set is_host = true
     where id = (select id from public.tajammo_mafia_players where room_id = r.id and not gone
                  order by (seen_at > now() - interval '15 seconds') desc, id limit 1);
  end if;
  if r.phase not in ('lobby', 'end') and me.alive then
    perform public.tajammo_mafia_heir(r.id);
    v_win := public.tajammo_mafia_win(r.id);
    if v_win is not null then perform public.tajammo_mafia_finish(r.id, v_win);
    else perform public.tajammo_mafia_tick(r.id); end if;
  end if;
  return jsonb_build_object('status', 'ok');
end $$;

-- بلاغ عن اسم مسيء (Apple 1.2 / سياسة كوكل للمحتوى اللي يكتبه المستخدم)
create or replace function public.tajammo_mafia_report(p_code text, p_token text, p_player bigint) returns jsonb
language plpgsql security definer set search_path to '' as $$
declare me public.tajammo_mafia_players%rowtype;
begin
  me := public.tajammo_mafia_auth(p_code, p_token);
  if me.id is null then return jsonb_build_object('status', 'not_found'); end if;
  insert into public.tajammo_mafia_reports (name, room_code, reporter)
  select p.name, p_code, me.token_hash from public.tajammo_mafia_players p
   where p.id = p_player and p.room_id = me.room_id and p.id <> me.id
  on conflict do nothing;
  return jsonb_build_object('status', 'ok');
end $$;

-- مسح الغرف القديمة والبلاغات: كل ساعة (إذا pg_cron موجود)، ومع كل غرفة جديدة هم
create or replace function public.tajammo_mafia_cleanup() returns void
language sql set search_path to '' as $$
  delete from public.tajammo_mafia_rooms where touched_at < now() - interval '3 hours' or created_at < now() - interval '24 hours';
  delete from public.tajammo_mafia_reports where created_at < now() - interval '90 days';
$$;
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('tajammo-mafia-cleanup', '41 * * * *', 'select public.tajammo_mafia_cleanup()');
  end if;
end $$;

-- ---------------- الصلاحيات ----------------
do $$
declare f record;
begin
  for f in select p.oid::regprocedure::text s, p.prosecdef d from pg_proc p
            join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.proname like 'tajammo\_mafia\_%' loop
    execute 'revoke all on function ' || f.s || ' from public, anon, authenticated';
    if f.d then execute 'grant execute on function ' || f.s || ' to anon, authenticated'; end if;
  end loop;
end $$;

commit;
