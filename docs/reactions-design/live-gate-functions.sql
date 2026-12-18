-- الدوال الحالية بالقاعدة (2026-12-19) — مرجع لتعديل «rx» (قرار ١٠). لا تنطبق من هنا.
-- grants: tajammo_app_gate_get → anon, authenticated, service_role ؛ tajammo_app_gate_set → authenticated, service_role
-- الجدول: public.tajammo_app_gate(platform text pk ('android'|'ios'), force boolean, min_version text, updated_at timestamptz, updated_by uuid)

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
      jsonb_build_object('force', false, 'min', null))
  );
$function$;

CREATE OR REPLACE FUNCTION public.tajammo_app_gate_set(p_platform text, p_force boolean, p_min text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_min text := nullif(btrim(coalesce(p_min, '')), '');
  v_row public.tajammo_app_gate%rowtype;
begin
  if auth.uid() is null or not coalesce(public.is_app_admin(), false) then
    raise exception 'NOT_ADMIN' using errcode = '42501';
  end if;
  if p_platform is null or p_platform not in ('android', 'ios') then
    raise exception 'BAD_PLATFORM' using errcode = '22023';
  end if;
  if p_force is null then
    raise exception 'BAD_INPUT' using errcode = '22023';
  end if;
  if v_min is not null and (char_length(v_min) > 20 or v_min !~ '^[0-9]{1,6}(\.[0-9]{1,6}){0,2}$') then
    raise exception 'BAD_VERSION' using errcode = '22023';
  end if;
  if p_force and v_min is null then
    raise exception 'MIN_REQUIRED' using errcode = '22023';
  end if;

  insert into public.tajammo_app_gate as g (platform, force, min_version, updated_at, updated_by)
  values (p_platform, p_force, v_min, now(), auth.uid())
  on conflict (platform) do update
     set force       = excluded.force,
         min_version = excluded.min_version,
         updated_at  = now(),
         updated_by  = excluded.updated_by
  returning g.* into v_row;

  return jsonb_build_object('platform', v_row.platform, 'force', v_row.force,
                            'min', v_row.min_version, 'updated_at', v_row.updated_at);
end
$function$;
