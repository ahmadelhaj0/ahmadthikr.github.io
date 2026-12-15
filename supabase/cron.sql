-- =====================================================================
-- المنبّه: بيشغّل الـ tick كل دقيقة، والصيانة مرّة باليوم
-- قبل ما تشغّلو: بدّل PROJECT_REF و CRON_SECRET تحت (سطرين بس)
-- =====================================================================
create extension if not exists pg_cron;
create extension if not exists pg_net;

-- إذا كنت مشغّلو قبل: منشيلو ومنرجع نحطّو
select cron.unschedule(jobname) from cron.job where jobname in ('thikr-tick', 'thikr-maintenance');

select cron.schedule(
  'thikr-tick',
  '* * * * *',
  $$
  select net.http_post(
    url := 'https://lridzhuybknbkeyzhirn.supabase.co/functions/v1/tick',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', '6OyPZ_csp3SkeK5MzbYs50ClmkzqjBZH'),
    body := '{}'::jsonb,
    timeout_milliseconds := 60000
  );
  $$
);

-- الصيانة: كل يوم الساعة 3:17 الصبح (UTC)
select cron.schedule('thikr-maintenance', '17 3 * * *', $$ select public.maintenance(); $$);

-- تنظيف سجلات pg_net و pg_cron القديمة كل يوم (لتضل الداتابيز صغيرة)
select cron.unschedule(jobname) from cron.job where jobname = 'thikr-cleanup-logs';
select cron.schedule('thikr-cleanup-logs', '27 3 * * *', $$
  delete from cron.job_run_details where end_time < now() - interval '2 days';
$$);
