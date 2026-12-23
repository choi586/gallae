-- 방을 마지막 수업일 며칠 뒤에 지울지 (1~30일, 기본 7일)
alter table rooms add column keep_days int not null default 7 check (keep_days between 1 and 30);
