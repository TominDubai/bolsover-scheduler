-- 021: PM jobs — what each PM owes this week (10 Dec 2026).
-- Until now the app collected things from PMs (reports, percentages, photos) and never told a PM what he had to do.
-- This is the Concept 5 "my ball" idea for Bolsover: a list of jobs per person, each with a due date and a tick.
--
-- Nothing new is stored. Every job is a fact the packages already hold (db/019 milestones) seen against the programme
-- dates (db/004), so a job is "done" the moment its milestone is stamped, from this screen or anywhere else:
--
--   per package   award subcontractor          due planned start − award lead (trade, default 21 days)   done = awarded_on
--                 materials + approvals in hand due planned start − approval lead (trade, default 7 days) done = approved_on
--                 start on site                 due planned start                                          done = on_site_on
--                 complete on site              due planned finish                                         done = complete_on
--                 snag and sign off             due planned finish + 7                                     done = snagged_on
--                 set planned dates             due today, when a package has no planned start            done = dates entered
--   per project   weekly check-in               due Thursday of the current week (LIVE only)               done = a check-in this week
--                 load the programme            due today, when a PRE_MOB / LIVE job has no packages       done = packages exist
--
-- Working back from planned start is the point: procurement goes red before site does.
-- Lead times are data on package_trades so long-lead trades (joinery, stone, glazing) can be pushed out without code.
--
-- Additive only: two columns with defaults and one view. Apply with execute_sql. Nothing dropped.
set search_path = scheduler, public;

alter table package_trades
  add column if not exists award_lead_days    int not null default 21 check (award_lead_days between 0 and 365),
  add column if not exists approval_lead_days int not null default 7  check (approval_lead_days between 0 and 365);

create or replace view pm_jobs with (security_invoker = true) as
with pr as (
  select p.id, p.name, p.enquiry_no, p.status, p.pm_id
  from projects p
  where p.status in ('WON', 'PRE_MOB', 'LIVE') and p.deleted_at is null and p.archived_at is null
), pk as (
  select k.id, k.project_id, k.code, k.name, k.sort, k.planned_start, k.planned_finish,
         k.awarded_on, k.approved_on, k.on_site_on, k.complete_on, k.snagged_on,
         coalesce(k.owner_id, pr.pm_id) as owner_id,
         t.name as trade, s.name as supplier,
         coalesce(t.award_lead_days, 21) as award_lead, coalesce(t.approval_lead_days, 7) as approval_lead
  from programme_packages k
  join pr on pr.id = k.project_id
  left join package_trades t on t.id = k.trade_id
  left join suppliers s on s.id = k.supplier_id
  where not k.cancelled
), jobs as (
  -- the five milestone jobs on every package that has planned dates
  select pk.id::text || ':' || j.kind as id, pk.project_id, pk.id as package_id, pk.owner_id, j.kind, j.step, j.label, j.milestone,
         j.due_on, j.done_on, pk.code as package_code, pk.name as package_name, pk.trade, pk.supplier, pk.sort
  from pk cross join lateral (values
    ('award',    1, 'Award subcontractor',            'awarded_on',  pk.planned_start - pk.award_lead,    pk.awarded_on),
    ('approve',  2, 'Materials and approvals in hand', 'approved_on', pk.planned_start - pk.approval_lead, pk.approved_on),
    ('start',    3, 'Start on site',                  'on_site_on',  pk.planned_start,                    pk.on_site_on),
    ('complete', 4, 'Complete on site',               'complete_on', pk.planned_finish,                   pk.complete_on),
    ('snag',     5, 'Snag and sign off',              'snagged_on',  pk.planned_finish + 7,               pk.snagged_on)
  ) as j(kind, step, label, milestone, due_on, done_on)
  where pk.planned_start is not null and j.due_on is not null
  union all
  -- a package nobody has dated yet
  select pk.id::text || ':dates', pk.project_id, pk.id, pk.owner_id, 'dates', 0, 'Set planned dates', null,
         current_date, null::date, pk.code, pk.name, pk.trade, pk.supplier, pk.sort
  from pk where pk.planned_start is null and pk.complete_on is null
  union all
  -- the weekly check-in on every live job
  select pr.id::text || ':checkin', pr.id, null, pr.pm_id, 'checkin', 0, 'Weekly check-in', null,
         (date_trunc('week', (now() at time zone 'Asia/Dubai'))::date + 3),
         (select max((c.created_at at time zone 'Asia/Dubai')::date) from checkins c
           where c.project_id = pr.id and c.week_start = date_trunc('week', (now() at time zone 'Asia/Dubai'))::date),
         null, null, null, null, 0
  from pr where pr.status = 'LIVE'
  union all
  -- a job that has started (or is about to) with no programme loaded: nothing else can be generated until this is done
  select pr.id::text || ':programme', pr.id, null, pr.pm_id, 'programme', 0, 'Load the programme', null,
         current_date, null::date, null, null, null, null, 0
  from pr where pr.status in ('PRE_MOB', 'LIVE') and not exists (select 1 from pk where pk.project_id = pr.id)
)
select j.*, pr.name as project_name, pr.enquiry_no, pr.status as project_status, pr.pm_id, o.name as owner,
       (j.done_on is null and j.due_on < current_date) as overdue,
       case when j.done_on is null then current_date - j.due_on end as days_late     -- negative = days still to go
from jobs j
join pr on pr.id = j.project_id
left join people o on o.id = j.owner_id;

grant select on pm_jobs to authenticated, service_role;
