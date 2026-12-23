-- 선택지를 올린 순서대로 보여 주기 위한 시각
alter table choices add column created_at timestamptz not null default now();
