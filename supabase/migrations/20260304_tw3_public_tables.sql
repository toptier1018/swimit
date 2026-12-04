-- 3주 집중 과정 — public 스키마 (PostgREST 즉시 사용 가능)
-- 테이블 prefix: tw3_

create extension if not exists pgcrypto;

create table if not exists public.tw3_applications (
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
      'pending_payment','paid_waiting','assigned','open_failed',
      'refund_needed','refund_processing','refunded','refund_failed','cancelled'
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

create index if not exists tw3_applications_status_idx on public.tw3_applications (status);
create index if not exists tw3_applications_match_idx on public.tw3_applications (coach, center, status);

create table if not exists public.tw3_application_slots (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.tw3_applications(id) on delete cascade,
  week1_date date not null,
  week2_date date not null,
  week3_date date not null,
  created_at timestamptz not null default now(),
  unique (application_id, week1_date),
  check (week2_date = week1_date + 7),
  check (week3_date = week1_date + 14)
);

create table if not exists public.tw3_courses (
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

alter table public.tw3_applications
  drop constraint if exists tw3_applications_course_id_fkey;
alter table public.tw3_applications
  add constraint tw3_applications_course_id_fkey
  foreign key (course_id) references public.tw3_courses(id);

create table if not exists public.tw3_course_members (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.tw3_courses(id) on delete restrict,
  application_id uuid not null references public.tw3_applications(id) on delete restrict,
  assigned_at timestamptz not null default now(),
  assigned_by text,
  unique (application_id),
  unique (course_id, application_id)
);

create table if not exists public.tw3_refunds (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.tw3_applications(id) on delete restrict,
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

create table if not exists public.tw3_sheet_outbox (
  id uuid primary key default gen_random_uuid(),
  application_id uuid references public.tw3_applications(id) on delete set null,
  course_id uuid references public.tw3_courses(id) on delete set null,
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

create table if not exists public.tw3_events (
  id uuid primary key default gen_random_uuid(),
  actor text,
  action text not null,
  entity_type text,
  entity_id text,
  detail jsonb,
  created_at timestamptz not null default now()
);

create or replace function public.tw3_course_lock_key(
  p_coach text, p_center text, p_week1 date
) returns bigint language sql immutable as $$
  select hashtextextended(p_coach || '|' || p_center || '|' || p_week1::text, 0);
$$;

create or replace function public.tw3_approve_course(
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
set search_path = public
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

  v_lock := public.tw3_course_lock_key(p_coach, p_center, p_week1);
  perform pg_advisory_xact_lock(v_lock);

  if exists (
    select 1 from public.tw3_courses c
    where c.coach = p_coach and c.center = p_center and c.week1_date = p_week1
      and c.status = 'approved'
  ) then
    raise exception 'COURSE_ALREADY_APPROVED';
  end if;

  select count(*) into v_eligible
  from public.tw3_applications a
  join public.tw3_application_slots s on s.application_id = a.id
  where a.id = any(p_application_ids)
    and a.coach = p_coach and a.center = p_center
    and a.status = 'paid_waiting' and a.course_id is null
    and s.week1_date = p_week1;

  if v_eligible <> array_length(p_application_ids, 1) then
    raise exception 'MEMBERS_NOT_ELIGIBLE';
  end if;

  select count(distinct x) into v_count from unnest(p_application_ids) as x;
  if v_count <> array_length(p_application_ids, 1) then
    raise exception 'DUPLICATE_MEMBER_IDS';
  end if;

  insert into public.tw3_courses (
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
  where public.tw3_courses.status <> 'approved'
  returning id into v_course_id;

  if v_course_id is null then
    raise exception 'COURSE_ALREADY_APPROVED';
  end if;

  foreach v_id in array p_application_ids loop
    insert into public.tw3_course_members (course_id, application_id, assigned_by)
    values (v_course_id, v_id, p_actor);

    update public.tw3_applications
      set status = 'assigned', course_id = v_course_id, updated_at = now()
    where id = v_id and status = 'paid_waiting' and course_id is null;

    if not found then
      raise exception 'ASSIGN_RACE';
    end if;
  end loop;

  insert into public.tw3_events (actor, action, entity_type, entity_id, detail)
  values (
    p_actor, 'course_approved', 'course', v_course_id::text,
    jsonb_build_object('coach', p_coach, 'center', p_center, 'week1', p_week1, 'members', p_application_ids)
  );

  return jsonb_build_object('ok', true, 'courseId', v_course_id, 'memberCount', array_length(p_application_ids, 1));
end;
$$;

grant usage on schema public to anon, authenticated, service_role;
grant all on all tables in schema public to service_role;
grant execute on function public.tw3_approve_course to service_role;
