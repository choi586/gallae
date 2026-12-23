-- 매일 새벽 3시(한국 시간)에 삭제일이 지난 방과 사진을 지운다.
-- Supabase 대시보드 > SQL Editor 에서 한 번 실행한다.
-- 실행 전에 두 군데를 바꾼다: 프로젝트주소, 여기에_CRON_SECRET (함수 비밀값 CRON_SECRET과 같은 값)

create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.schedule(
  'gallae-cleanup',
  '0 18 * * *', -- UTC 18시 = 한국 시간 새벽 3시
  $$
  select net.http_post(
    url := 'https://프로젝트주소.supabase.co/functions/v1/api/cleanup',
    headers := '{"Content-Type": "application/json", "x-gallae-cron": "여기에_CRON_SECRET"}'::jsonb,
    body := '{}'::jsonb
  );
  $$
);
