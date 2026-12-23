-- 갈래 사양서의 데이터 구조.
-- 학생 기기는 DB에 직접 접근하지 않는다. 모든 표에 RLS를 켜고 정책을 두지 않아 직접 접근을 막는다.

create table rooms (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  title text not null default '',
  common_scene jsonb not null,
  group_count int not null,
  locked boolean not null default false,
  share_enabled boolean not null default false,
  share_token text,
  last_class_date date not null default current_date,
  delete_at timestamptz not null,
  created_at timestamptz not null default now()
);

create table groups (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references rooms(id) on delete cascade,
  name text not null,
  sort int not null default 0
);

create table students (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references rooms(id) on delete cascade,
  group_id uuid not null references groups(id) on delete cascade,
  nickname text not null,
  resume_code_hash text not null,
  resume_fail_count int not null default 0,
  resume_locked_until timestamptz,
  token_hash text not null unique,
  last_seen_at timestamptz not null default now(),
  unique (room_id, nickname)
);

create table choices (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references groups(id) on delete cascade,
  label text not null default '',
  reason text not null default '',
  created_by uuid references students(id) on delete set null,
  -- 한 명은 선택지 하나만 맡는다.
  claimed_by uuid unique references students(id) on delete set null,
  first_scene_id uuid
);

create table scenes (
  id uuid primary key,
  choice_id uuid not null references choices(id) on delete cascade,
  title text not null default '',
  bg_preset text,
  bg_image_id uuid,
  bg_position jsonb not null default '{"x":50,"y":50}',
  char_preset text,
  char_image_id uuid,
  char_position text not null default 'center',
  lines jsonb not null default '[]',
  buttons jsonb not null default '[]',
  is_ending boolean not null default false,
  hidden boolean not null default false,
  sort int not null default 0,
  version int not null default 1,
  updated_at timestamptz not null default now()
);

create table images (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references rooms(id) on delete cascade,
  student_id uuid references students(id) on delete set null,
  kind text not null,
  path text not null,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected'))
);

create index on groups (room_id);
create index on students (group_id);
create index on choices (group_id);
create index on scenes (choice_id);
create index on images (room_id);

alter table rooms enable row level security;
alter table groups enable row level security;
alter table students enable row level security;
alter table choices enable row level security;
alter table scenes enable row level security;
alter table images enable row level security;
