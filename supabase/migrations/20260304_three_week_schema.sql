-- SWIMIT 코치별 3주 집중 과정 (schema: three_week)
-- Target project: swimit_schedule (ezksfgpjgmtlehfsuiva)
-- Do NOT apply application traffic to unrelated Supabase projects.

create schema if not exists three_week;

create extension if not exists pgcrypto with schema extensions;

-- ── applications (신청·결제) ─────────────────────────────────────────
create table if not exists three_week.applications (
  id uuid primary key default gen_random_uuid(),
  order_number text not null unique,
  toss_order_id text not null unique,
  coach text not null,
  center text not null,
  customer_name text not null,
  customer_phone text not null,
  amount integer not null default 290000 check (amount = 290000),
  status text not null default 'pending_payment'
    check (status in (
      'pending_payment',
      'paid_waiting',
      'assigned',
      'open_failed',
      'refund_needed',
      'refund_processing',
      'refunded',
      'refund_failed',
      'cancelled'
    )),
  payment_key text,
  paid_at timestamptz,
  refund_deadline_at timestamptz,
  course_id uuid,
  privacy_agreed_at timestamptz,
  terms_agreed_at timestamptz,
  sheet_synced_at timestamptz,
  sheet_sync_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists applications_status_idx
  on three_week.applications (status);
create index if not exists applications_match_idx
  on three_week.applications (coach, center, status);
create index if not exists applications_refund_deadline_idx
  on three_week.applications (refund_deadline_at)
  where status in ('paid_waiting', 'open_failed', 'refund_needed', 'refund_failed');

-- 희망 3주 일정 (연속 일요일 week1 기준)
create table if not exists three_week.application_slots (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references three_week.applications(id) on delete cascade,
  week1_date date not null,
  week2_date date not null,
  week3_date date not null,
  created_at timestamptz not null default now(),
  unique (application_id, week1_date),
  check (week2_date = week1_date + 7),
  check (week3_date = week1_date + 14)
);

create index if not exists application_slots_week1_idx
  on three_week.application_slots (week1_date);

-- ── courses (개설 반) ────────────────────────────────────────────────
create table if not exists three_week.courses (
  id uuid primary key default gen_random_uuid(),
  coach text not null,
  center text not null,
  week1_date date not null,
  week2_date date not null,
  week3_date date not null,
  capacity integer not null default 7 check (capacity = 7),
  member_count integer not null default 0 check (member_count >= 0 and member_count <= 7),
  coach_confirmed boolean not null default false,
  venue_week1_confirmed boolean not null default false,
  venue_week2_confirmed boolean not null default false,
  venue_week3_confirmed boolean not null default false,
  status text not null default 'draft'
    check (status in ('draft', 'approved', 'failed', 'cancelled')),
  approved_at timestamptz,
  approved_by text,
  failed_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (week2_date = week1_date + 7),
  check (week3_date = week1_date + 14),
  unique (coach, center, week1_date)
);

alter table three_week.applications
  drop constraint if exists applications_course_id_fkey;
alter table three_week.applications
  add constraint applications_course_id_fkey
  foreign key (course_id) references three_week.courses(id);

-- ── course_members (배정, 1결제=1반) ────────────────────────────────
create table if not exists three_week.course_members (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references three_week.courses(id) on delete restrict,
  application_id uuid not null references three_week.applications(id) on delete restrict,
  assigned_at timestamptz not null default now(),
  assigned_by text,
  unique (application_id),
  unique (course_id, application_id)
);

create index if not exists course_members_course_idx
  on three_week.course_members (course_id);

-- ── refunds ──────────────────────────────────────────────────────────
create table if not exists three_week.refunds (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references three_week.applications(id) on delete restrict,
  status text not null default 'needed'
    check (status in ('needed', 'processing', 'succeeded', 'failed')),
  reason text not null,
  idempotency_key text not null unique,
  toss_cancel_payment_key text,
  toss_cancel_result jsonb,
  attempt_count integer not null default 0,
  last_error text,
  operator_note text,
  operator_acked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (application_id)
);

-- ── sheet_outbox (시트 반영 실패 재시도) ─────────────────────────────
create table if not exists three_week.sheet_outbox (
  id uuid primary key default gen_random_uuid(),
  application_id uuid references three_week.applications(id) on delete set null,
  course_id uuid references three_week.courses(id) on delete set null,
  event_type text not null,
  payload jsonb not null,
  status text not null default 'pending'
    check (status in ('pending', 'processing', 'done', 'failed')),
  attempt_count integer not null default 0,
  last_error text,
  next_retry_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists sheet_outbox_retry_idx
  on three_week.sheet_outbox (status, next_retry_at);

-- ── events (감사 로그) ───────────────────────────────────────────────
create table if not exists three_week.events (
  id uuid primary key default gen_random_uuid(),
  actor text,
  action text not null,
  entity_type text,
  entity_id text,
  detail jsonb,
  created_at timestamptz not null default now()
);

create index if not exists events_created_idx
  on three_week.events (created_at desc);

-- 결제 완료 건만 매칭에 쓰도록 부분 유니크는 애플리케이션에서 강제.
-- 동시 승인 보호용 advisory lock 키 헬퍼
create or replace function three_week.course_lock_key(
  p_coach text,
  p_center text,
  p_week1 date
) returns bigint
language sql
immutable
as $$
  select hashtextextended(p_coach || '|' || p_center || '|' || p_week1::text, 0);
$$;

-- 개설 승인 RPC (동시성·정원·최소인원·확인 조건)
create or replace function three_week.approve_course(
  p_coach text,
  p_center text,
  p_week1 date,
  p_application_ids uuid[],
  p_coach_confirmed boolean,
  p_venue_w1 boolean,
  p_venue_w2 boolean,
  p_venue_w3 boolean,
  p_actor text
) returns jsonb
language plpgsql
security definer
set search_path = three_week, public
as $$
declare
  v_lock bigint;
  v_week2 date := p_week1 + 7;
  v_week3 date := p_week1 + 14;
  v_count int;
  v_course_id uuid;
  v_id uuid;
  v_eligible int;
begin
  if array_length(p_application_ids, 1) is null
     or array_length(p_application_ids, 1) < 5
     or array_length(p_application_ids, 1) > 7 then
    raise exception 'ASSIGN_COUNT_INVALID';
  end if;

  if not (p_coach_confirmed and p_venue_w1 and p_venue_w2 and p_venue_w3) then
    raise exception 'CONFIRMATIONS_INCOMPLETE';
  end if;

  v_lock := three_week.course_lock_key(p_coach, p_center, p_week1);
  perform pg_advisory_xact_lock(v_lock);

  -- 이미 승인된 동일 반이 있으면 거부
  if exists (
    select 1 from three_week.courses c
    where c.coach = p_coach and c.center = p_center and c.week1_date = p_week1
      and c.status = 'approved'
  ) then
    raise exception 'COURSE_ALREADY_APPROVED';
  end if;

  -- 선택 인원이 모두 결제완료·미배정·해당 슬롯 가능인지 검증
  select count(*) into v_eligible
  from three_week.applications a
  join three_week.application_slots s on s.application_id = a.id
  where a.id = any(p_application_ids)
    and a.coach = p_coach
    and a.center = p_center
    and a.status = 'paid_waiting'
    and a.course_id is null
    and s.week1_date = p_week1;

  if v_eligible <> array_length(p_application_ids, 1) then
    raise exception 'MEMBERS_NOT_ELIGIBLE';
  end if;

  -- 동일 인원이 다른 배열에 중복되지 않았는지
  select count(distinct x) into v_count from unnest(p_application_ids) as x;
  if v_count <> array_length(p_application_ids, 1) then
    raise exception 'DUPLICATE_MEMBER_IDS';
  end if;

  insert into three_week.courses (
    coach, center, week1_date, week2_date, week3_date,
    capacity, member_count,
    coach_confirmed, venue_week1_confirmed, venue_week2_confirmed, venue_week3_confirmed,
    status, approved_at, approved_by
  ) values (
    p_coach, p_center, p_week1, v_week2, v_week3,
    7, array_length(p_application_ids, 1),
    true, true, true, true,
    'approved', now(), p_actor
  )
  on conflict (coach, center, week1_date) do update
    set status = excluded.status,
        member_count = excluded.member_count,
        coach_confirmed = true,
        venue_week1_confirmed = true,
        venue_week2_confirmed = true,
        venue_week3_confirmed = true,
        approved_at = excluded.approved_at,
        approved_by = excluded.approved_by,
        updated_at = now()
  where three_week.courses.status <> 'approved'
  returning id into v_course_id;

  if v_course_id is null then
    select id into v_course_id from three_week.courses
    where coach = p_coach and center = p_center and week1_date = p_week1;
    if exists (select 1 from three_week.courses where id = v_course_id and status = 'approved' and member_count > 0) then
      raise exception 'COURSE_ALREADY_APPROVED';
    end if;
  end if;

  foreach v_id in array p_application_ids loop
    insert into three_week.course_members (course_id, application_id, assigned_by)
    values (v_course_id, v_id, p_actor);

    update three_week.applications
      set status = 'assigned',
          course_id = v_course_id,
          updated_at = now()
    where id = v_id
      and status = 'paid_waiting'
      and course_id is null;

    if not found then
      raise exception 'ASSIGN_RACE';
    end if;
  end loop;

  insert into three_week.events (actor, action, entity_type, entity_id, detail)
  values (
    p_actor,
    'course_approved',
    'course',
    v_course_id::text,
    jsonb_build_object(
      'coach', p_coach,
      'center', p_center,
      'week1', p_week1,
      'members', p_application_ids
    )
  );

  return jsonb_build_object('ok', true, 'courseId', v_course_id, 'memberCount', array_length(p_application_ids, 1));
end;
$$;

revoke all on function three_week.approve_course from public;
grant execute on function three_week.approve_course to service_role;

alter table three_week.applications enable row level security;
alter table three_week.application_slots enable row level security;
alter table three_week.courses enable row level security;
alter table three_week.course_members enable row level security;
alter table three_week.refunds enable row level security;
alter table three_week.sheet_outbox enable row level security;
alter table three_week.events enable row level security;

-- anon/authenticated: 직접 테이블 접근 금지 (서버 service_role만)
