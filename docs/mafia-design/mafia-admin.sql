-- ============ مافيا: بلاغات الأسماء بلوحة الإدارة (بعد mafia.sql) ============
-- دالتين جديدة وعمودين بجدول البلاغات. ما تغيّر أي دالة موجودة، وتشتغل بأمان لو انعادت.
begin;
alter table public.tajammo_mafia_reports
  add column if not exists action     text check (action in ('dismissed', 'handled')),
  add column if not exists handled_at timestamptz,
  add column if not exists handled_by uuid;

-- كل اسم سطر واحد: كم بلاغ، من شوكت، والفلتر يرفضه هسه لو لا
create or replace function public.tajammo_admin_mafia_reports() returns jsonb
language plpgsql stable security definer set search_path to '' as $$
begin
  if public.tajammo_mod_admin() is null then raise exception 'NOT_ADMIN' using errcode = '42501'; end if;
  return jsonb_build_object('items', (
    select coalesce(jsonb_agg(jsonb_build_object('name', y.name, 'n', y.n, 'reporters', y.who, 'first_at', y.first_at,
                                                 'last_at', y.last_at, 'filtered', public.tajammo_name_problem(y.name) is not null)
                              order by y.first_at), '[]'::jsonb)
      from (select r.name, count(*) n, count(distinct r.reporter) who, min(r.created_at) first_at, max(r.created_at) last_at
              from public.tajammo_mafia_reports r where r.handled_at is null
             group by r.name order by min(r.created_at) limit 100) y));
end $$;

-- يسدّ كل بلاغات هذا الاسم المفتوحة
create or replace function public.tajammo_admin_mafia_close(p_name text, p_action text) returns integer
language plpgsql security definer set search_path to '' as $$
declare v_admin uuid := public.tajammo_mod_admin(); v_n integer;
begin
  if v_admin is null then raise exception 'NOT_ADMIN' using errcode = '42501'; end if;
  if p_name is null or p_action is null or p_action not in ('dismissed', 'handled') then
    raise exception 'BAD_INPUT' using errcode = '22023';
  end if;
  update public.tajammo_mafia_reports set action = p_action, handled_at = now(), handled_by = v_admin
   where name = p_name and handled_at is null;
  get diagnostics v_n = row_count;
  return v_n;
end $$;

revoke all on function public.tajammo_admin_mafia_reports(), public.tajammo_admin_mafia_close(text, text) from public, anon, authenticated;
grant execute on function public.tajammo_admin_mafia_reports(), public.tajammo_admin_mafia_close(text, text) to authenticated;
commit;
