-- 3주 과정: 무료 사전신청 → 결제안내 → 개설확정

alter table public.tw3_applications
  alter column toss_order_id drop not null;

alter table public.tw3_applications
  drop constraint if exists tw3_applications_status_check;

alter table public.tw3_applications
  add constraint tw3_applications_status_check
  check (status in (
    'pre_applied',
    'under_review',
    'payment_invited',
    'pending_payment',
    'paid_waiting',
    'assigned',
    'open_failed',
    'refund_needed',
    'refund_processing',
    'refunded',
    'refund_failed',
    'cancelled'
  ));

alter table public.tw3_applications
  add column if not exists schedule_flexibility text
    check (schedule_flexibility in ('selected_only', 'other_ok'));

alter table public.tw3_applications
  add column if not exists payment_invited_at timestamptz;

alter table public.tw3_applications
  add column if not exists payment_deadline_at timestamptz;

alter table public.tw3_applications
  add column if not exists invited_week1_date date;

alter table public.tw3_applications
  add column if not exists invited_week2_date date;

alter table public.tw3_applications
  add column if not exists invited_week3_date date;

alter table public.tw3_applications
  add column if not exists proposed_week1_date date;

alter table public.tw3_applications
  add column if not exists proposed_week2_date date;

alter table public.tw3_applications
  add column if not exists proposed_week3_date date;

alter table public.tw3_applications
  add column if not exists proposed_confirmed_at timestamptz;

alter table public.tw3_applications
  add column if not exists proposed_rejected_at timestamptz;

alter table public.tw3_applications
  add column if not exists refund_policy text
    check (refund_policy in ('legacy_60_days', 'payment_deadline'));

-- 기존 즉시결제 건 보존: 60일 규칙 유지
update public.tw3_applications
set refund_policy = 'legacy_60_days'
where status in ('paid_waiting', 'assigned', 'open_failed', 'refund_needed', 'refund_processing', 'refunded', 'refund_failed')
  and refund_policy is null
  and paid_at is not null;

update public.tw3_applications
set refund_policy = 'payment_deadline'
where refund_policy is null;

-- 후보 반(검토용) — 개설 전 대관/코치 확인 + 결제마감
create table if not exists public.tw3_course_candidates (
  id uuid primary key default gen_random_uuid(),
  coach text not null,
  center text not null,
  week1_date date not null,
  week2_date date not null,
  week3_date date not null,
  coach_confirmed boolean not null default false,
  venue_week1_confirmed boolean not null default false,
  venue_week2_confirmed boolean not null default false,
  venue_week3_confirmed boolean not null default false,
  payment_deadline_at timestamptz,
  status text not null default 'reviewing'
    check (status in ('reviewing', 'payment_open', 'approved', 'failed', 'cancelled')),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (week2_date = week1_date + 7),
  check (week3_date = week1_date + 14),
  unique (coach, center, week1_date)
);

alter table public.tw3_applications
  add column if not exists candidate_id uuid references public.tw3_course_candidates(id);
