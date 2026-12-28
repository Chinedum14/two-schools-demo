-- Two Schools: one Supabase project, many schools, and no school can see
-- another school's data. The database enforces that, not the app code.
--
-- How:
--   1. Every table that holds school data has a school_id column.
--   2. Row Level Security is on for every table. Each policy compares the
--      row's school_id with the school in the signed-in user's JWT
--      (app_metadata.school_id). Only the server can set app_metadata;
--      users cannot edit it, unlike user_metadata.
--   3. Composite foreign keys stop a row pointing at another school's row,
--      even when written by the server's secret key (which skips RLS).
--   4. The browser only ever holds the publishable (anon) key.

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table public.schools (
  id         uuid primary key default gen_random_uuid(),
  name       text not null,
  created_at timestamptz not null default now()
);

-- Who works at which school. The same school_id is copied into the user's
-- app_metadata by the server when the membership is created (see seed).
create table public.school_members (
  user_id    uuid not null references auth.users (id) on delete cascade,
  school_id  uuid not null references public.schools (id) on delete cascade,
  full_name  text not null,
  role       text not null default 'bursar' check (role in ('bursar')),
  primary key (user_id, school_id)
);

create table public.students (
  id           uuid primary key default gen_random_uuid(),
  school_id    uuid not null references public.schools (id) on delete cascade,
  full_name    text not null check (char_length(full_name) between 1 and 80),
  class_name   text not null check (char_length(class_name) between 1 and 40),
  parent_email text not null check (parent_email like '%@%'),
  created_at   timestamptz not null default now(),
  unique (id, school_id)
);

create table public.invoices (
  id          uuid primary key default gen_random_uuid(),
  school_id   uuid not null references public.schools (id) on delete cascade,
  student_id  uuid not null,
  description text not null check (char_length(description) between 1 and 80),
  amount_kobo integer not null check (amount_kobo between 10000 and 100000000),
  status      text not null default 'unpaid' check (status in ('unpaid', 'paid')),
  paid_at     timestamptz,
  created_at  timestamptz not null default now(),
  unique (id, school_id),
  -- An invoice can only belong to a student of the same school.
  foreign key (student_id, school_id)
    references public.students (id, school_id) on delete cascade
);

create table public.payments (
  id          uuid primary key default gen_random_uuid(),
  school_id   uuid not null references public.schools (id) on delete cascade,
  invoice_id  uuid not null,
  reference   text not null unique,
  amount_kobo integer not null check (amount_kobo > 0),
  status      text not null default 'pending'
              check (status in ('pending', 'success', 'failed')),
  note        text,
  paystack_id bigint,
  channel     text,
  paid_at     timestamptz,
  created_at  timestamptz not null default now(),
  -- A payment can only belong to an invoice of the same school.
  foreign key (invoice_id, school_id)
    references public.invoices (id, school_id) on delete cascade
);

create index students_school_id_idx on public.students (school_id);
create index invoices_school_id_idx on public.invoices (school_id);
create index invoices_student_idx   on public.invoices (student_id, school_id);
create index payments_school_id_idx on public.payments (school_id);
create index payments_invoice_idx   on public.payments (invoice_id, school_id);
create index members_school_id_idx  on public.school_members (school_id);

-- ---------------------------------------------------------------------------
-- The signed-in user's school, read from the JWT
-- ---------------------------------------------------------------------------

create function public.current_school_id()
returns uuid
language sql
stable
set search_path = ''
as $$
  select nullif(auth.jwt() -> 'app_metadata' ->> 'school_id', '')::uuid
$$;

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------
-- Policies call (select public.current_school_id()) rather than the bare
-- function, so Postgres works it out once per query, not once per row.

alter table public.schools        enable row level security;
alter table public.school_members enable row level security;
alter table public.students       enable row level security;
alter table public.invoices       enable row level security;
alter table public.payments       enable row level security;

create policy "see own school" on public.schools
  for select to authenticated
  using (id = (select public.current_school_id()));

create policy "see own school's staff" on public.school_members
  for select to authenticated
  using (school_id = (select public.current_school_id()));

create policy "see own school's students" on public.students
  for select to authenticated
  using (school_id = (select public.current_school_id()));

create policy "add students to own school only" on public.students
  for insert to authenticated
  with check (school_id = (select public.current_school_id()));

-- using: which rows you may touch. with check: what the row may become.
-- Together they stop editing another school's student AND moving your own
-- student into another school.
create policy "edit own school's students" on public.students
  for update to authenticated
  using (school_id = (select public.current_school_id()))
  with check (school_id = (select public.current_school_id()));

create policy "see own school's invoices" on public.invoices
  for select to authenticated
  using (school_id = (select public.current_school_id()));

create policy "bill own school's students only" on public.invoices
  for insert to authenticated
  with check (
    school_id = (select public.current_school_id())
    and status = 'unpaid'
    and paid_at is null
  );

-- No update policy on invoices: staff cannot mark an invoice paid by hand.
-- Only settle_payment() does that, after Paystack confirms the money.

create policy "see own school's payments" on public.payments
  for select to authenticated
  using (school_id = (select public.current_school_id()));

-- No insert/update policy on payments: only the server writes them.

-- ---------------------------------------------------------------------------
-- A view that respects RLS
-- ---------------------------------------------------------------------------
-- Without security_invoker a view runs as its owner and skips RLS, which
-- would leak every school's totals.

create view public.school_totals
with (security_invoker = true) as
select
  school_id,
  count(*) filter (where status = 'unpaid')                     as unpaid_count,
  coalesce(sum(amount_kobo) filter (where status = 'unpaid'), 0) as outstanding_kobo,
  count(*) filter (where status = 'paid')                       as paid_count,
  coalesce(sum(amount_kobo) filter (where status = 'paid'), 0)   as collected_kobo
from public.invoices
group by school_id;

-- ---------------------------------------------------------------------------
-- Settling a Paystack payment (server only)
-- ---------------------------------------------------------------------------
-- Called after the server has confirmed the charge with Paystack, from the
-- payment callback and from the webhook. Either may arrive first, or twice,
-- so it locks the payment row and is safe to call again.

create function public.settle_payment(
  p_reference   text,
  p_amount_kobo integer,
  p_paystack_id bigint,
  p_channel     text,
  p_paid_at     timestamptz
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_payment public.payments%rowtype;
  v_invoice_paid boolean;
begin
  select * into v_payment
    from public.payments
   where reference = p_reference
     for update;

  if not found then
    return 'unknown_reference';
  end if;

  if v_payment.status = 'success' then
    return 'already_settled';
  end if;

  -- Paystack says a different amount was paid from the one we asked for.
  if v_payment.amount_kobo <> p_amount_kobo then
    update public.payments
       set status = 'failed',
           note = format('amount mismatch: expected %s, got %s',
                         v_payment.amount_kobo, p_amount_kobo)
     where id = v_payment.id;
    return 'amount_mismatch';
  end if;

  select status = 'paid' into v_invoice_paid
    from public.invoices
   where id = v_payment.invoice_id
     and school_id = v_payment.school_id
     for update;

  update public.payments
     set status = 'success',
         paystack_id = p_paystack_id,
         channel = p_channel,
         paid_at = p_paid_at,
         note = case when v_invoice_paid
                     then 'invoice was already paid: refund this payment'
                end
   where id = v_payment.id;

  if v_invoice_paid then
    return 'duplicate_payment';
  end if;

  update public.invoices
     set status = 'paid',
         paid_at = p_paid_at
   where id = v_payment.invoice_id
     and school_id = v_payment.school_id;

  return 'settled';
end;
$$;

-- ---------------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------------
-- Signed-out visitors get nothing. Signed-in users get only what the
-- policies above allow. The server's secret key (service_role) does the rest.

revoke all on all tables in schema public from anon, authenticated;
revoke all on function public.settle_payment(text, integer, bigint, text, timestamptz)
  from public, anon, authenticated;
revoke all on function public.current_school_id() from public, anon;

grant select on public.schools, public.school_members, public.payments,
                public.school_totals to authenticated;
grant select, insert, update on public.students to authenticated;
grant select, insert on public.invoices to authenticated;
grant execute on function public.current_school_id() to authenticated;

grant all on all tables in schema public to service_role;
grant execute on function public.settle_payment(text, integer, bigint, text, timestamptz)
  to service_role;
