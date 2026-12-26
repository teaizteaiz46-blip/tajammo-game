-- يرجّع كلشي مثل قبل (يمسح الغرف الشغّالة والبلاغات)
begin;
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'tajammo-mafia-cleanup';
  end if;
end $$;
drop function if exists public.tajammo_admin_mafia_reports(), public.tajammo_admin_mafia_close(text, text);
drop table if exists public.tajammo_mafia_players, public.tajammo_mafia_rooms, public.tajammo_mafia_settings, public.tajammo_mafia_reports cascade;
do $$ declare f record; begin
  for f in select p.oid::regprocedure::text s from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.proname like 'tajammo\_mafia\_%' loop
    execute 'drop function ' || f.s || ' cascade';
  end loop; end $$;
commit;
