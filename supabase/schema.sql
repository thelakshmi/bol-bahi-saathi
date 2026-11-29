-- ---------------------------------------------------------------------------
-- Dukaan Saathi — Supabase schema (PostgreSQL)
--
-- Paste this whole file into the Supabase SQL editor and run it once.
-- It is a *single* schema file on purpose: Lovable owns `supabase/migrations/`,
-- so hand-written migration files are out of scope for this repo.
-- ---------------------------------------------------------------------------

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table if not exists customers (
  id          text primary key,          -- app-managed id, e.g. 'c-ramesh-patil'
  name        text not null,
  name_hi     text not null default '',  -- Devanagari name for Hindi transcripts
  initials    text not null default '',
  locality    text not null default '',
  locality_hi text not null default '',
  phone       text not null default '',  -- E.164 without '+', e.g. '919876543210'
  balance     integer not null default 0, -- running udhaar, kept in sync below
  created_at  timestamptz not null default now()
);

create table if not exists transactions (
  id          text primary key,
  customer_id text not null references customers (id) on delete cascade,
  amount      integer not null check (amount > 0),
  type        text not null check (type in ('credit', 'payment')),
  note        text not null default '',
  created_at  timestamptz not null default now()
);

create index if not exists transactions_customer_idx on transactions (customer_id);
create index if not exists transactions_created_idx on transactions (created_at desc);

alter table customers enable row level security;
alter table transactions enable row level security;
-- No policies on purpose: the service-role key bypasses RLS, the anon key cannot
-- read anything. Add SELECT policies here if you later want a public read path.

-- Explicit grants: some projects have no default table privileges, and without
-- these the service-role key gets "permission denied for table customers".
-- RLS above stays on, so the anon key still sees nothing without a policy.
grant usage on schema public to anon, authenticated, service_role;
grant select, insert, update, delete on customers, transactions to service_role;

-- ---------------------------------------------------------------------------
-- Atomic ledger writes — balance + row move together
-- ---------------------------------------------------------------------------

create or replace function add_transaction(
  p_id text,
  p_customer_id text,
  p_amount integer,
  p_type text,
  p_note text default '',
  p_created_at timestamptz default now()
) returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_balance integer;
begin
  if p_amount is null or p_amount <= 0 then
    raise exception 'amount must be a positive number of rupees';
  end if;
  if p_type not in ('credit', 'payment') then
    raise exception 'type must be credit or payment';
  end if;

  insert into transactions (id, customer_id, amount, type, note, created_at)
  values (p_id, p_customer_id, abs(p_amount), p_type, coalesce(p_note, ''), coalesce(p_created_at, now()))
  on conflict (id) do nothing;

  update customers
     set balance = balance + case when p_type = 'credit' then abs(p_amount) else -abs(p_amount) end
   where id = p_customer_id
  returning balance into v_balance;

  if v_balance is null then
    raise exception 'unknown customer %', p_customer_id;
  end if;

  return json_build_object('balance', v_balance);
end;
$$;

create or replace function correct_transaction(p_id text, p_amount integer)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row transactions%rowtype;
  v_delta integer;
  v_balance integer;
begin
  if p_amount is null or p_amount <= 0 then
    raise exception 'amount must be a positive number of rupees';
  end if;

  select * into v_row from transactions where id = p_id for update;
  if not found then
    raise exception 'transaction % not found', p_id;
  end if;

  v_delta := p_amount - v_row.amount;

  update transactions set amount = p_amount where id = p_id;

  update customers
     set balance = balance + case when v_row.type = 'credit' then v_delta else -v_delta end
   where id = v_row.customer_id
  returning balance into v_balance;

  return json_build_object('balance', coalesce(v_balance, 0), 'previous', v_row.amount);
end;
$$;

create or replace function undo_transaction(p_id text)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row transactions%rowtype;
  v_balance integer;
begin
  select * into v_row from transactions where id = p_id for update;
  if not found then
    return json_build_object('balance', null);
  end if;

  delete from transactions where id = p_id;

  update customers
     set balance = balance - case when v_row.type = 'credit' then v_row.amount else -v_row.amount end
   where id = v_row.customer_id
  returning balance into v_balance;

  return json_build_object('balance', coalesce(v_balance, 0));
end;
$$;

create or replace function recompute_balances()
returns void
language sql
security definer
set search_path = public
as $$
  update customers c
     set balance = coalesce(t.total, 0)
    from (
      select customer_id,
             sum(case when type = 'credit' then amount else -amount end) as total
        from transactions
       group by customer_id
    ) t
   where t.customer_id = c.id;
$$;
