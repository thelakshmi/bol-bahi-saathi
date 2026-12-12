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

-- Shelf and bill book. Prices are rupees, GST is charged on top of them;
-- stock is numeric because loose goods are sold in half-kilo steps.
create table if not exists items (
  id         text primary key,            -- app-managed id, e.g. 'i-maggi'
  name       text not null,
  unit       text not null default 'pc',  -- kg | g | l | ml | pc | pkt | dozen
  price      numeric(10,2) not null check (price >= 0),
  stock      numeric(10,2) not null default 0,
  gst_rate   integer not null default 0 check (gst_rate in (0, 5, 12, 18)),
  updated_at timestamptz not null default now()
);

create table if not exists bills (
  id             text primary key,
  number         integer not null unique,  -- printed as INV-0007
  customer_id    text references customers (id) on delete set null,
  customer_name  text not null default '',
  lines          jsonb not null,           -- [{itemId, name, qty, rate, gstRate}]
  subtotal       numeric(10,2) not null,
  gst            numeric(10,2) not null,
  total          numeric(10,2) not null,
  mode           text not null check (mode in ('cash', 'upi', 'udhaar')),
  transaction_id text references transactions (id) on delete set null,
  created_at     timestamptz not null default now()
);

create index if not exists bills_created_idx on bills (created_at desc);

alter table customers enable row level security;
alter table transactions enable row level security;
alter table items enable row level security;
alter table bills enable row level security;
-- No policies on purpose: the service-role key bypasses RLS, the anon key cannot
-- read anything. Add SELECT policies here if you later want a public read path.

-- Explicit grants: some projects have no default table privileges, and without
-- these the service-role key gets "permission denied for table customers".
-- RLS above stays on, so the anon key still sees nothing without a policy.
grant usage on schema public to anon, authenticated, service_role;
grant select, insert, update, delete on customers, transactions, items, bills to service_role;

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

-- ---------------------------------------------------------------------------
-- Atomic billing — bill + stock counters + the udhaar khata row move together
-- ---------------------------------------------------------------------------

create or replace function apply_bill(
  p_id text,
  p_number integer,
  p_customer_id text,
  p_customer_name text,
  p_lines jsonb,
  p_subtotal numeric,
  p_gst numeric,
  p_total numeric,
  p_mode text,
  p_created_at timestamptz default now(),
  p_note text default '',
  p_transaction_id text default null,
  p_stock jsonb default '[]'::jsonb
) returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_stock jsonb;
  v_balance integer;
begin
  if p_mode not in ('cash', 'upi', 'udhaar') then
    raise exception 'mode must be cash, upi or udhaar';
  end if;
  if p_lines is null or jsonb_array_length(p_lines) = 0 then
    raise exception 'bill has no lines';
  end if;
  if p_total is null or p_total <= 0 then
    raise exception 'total must be a positive amount';
  end if;
  if p_mode = 'udhaar' and (p_customer_id is null or p_transaction_id is null) then
    raise exception 'udhaar bills need a customer and a transaction id';
  end if;

  insert into bills (id, number, customer_id, customer_name, lines, subtotal, gst, total,
                     mode, transaction_id, created_at)
  values (p_id, p_number, p_customer_id, coalesce(p_customer_name, ''), p_lines,
          coalesce(p_subtotal, 0), coalesce(p_gst, 0), p_total, p_mode,
          p_transaction_id, coalesce(p_created_at, now()))
  on conflict (id) do nothing;

  if not found then
    -- A retry of an already-applied bill: report state, change nothing.
    select balance into v_balance from customers where id = p_customer_id;
    return json_build_object('balance', v_balance, 'applied', false);
  end if;

  -- Stock counters move with the bill. They may go negative on purpose: the
  -- shop sold more than the last count, and reality wins over the counter.
  for v_stock in select value from jsonb_array_elements(coalesce(p_stock, '[]'::jsonb)) loop
    update items
       set stock = round(stock - (v_stock->>'qty')::numeric, 2),
           updated_at = now()
     where id = (v_stock->>'itemId')::text;
  end loop;

  if p_mode = 'udhaar' then
    insert into transactions (id, customer_id, amount, type, note, created_at)
    values (p_transaction_id, p_customer_id, round(p_total)::integer, 'credit',
            coalesce(p_note, ''), coalesce(p_created_at, now()))
    on conflict (id) do nothing;

    if found then
      update customers
         set balance = balance + round(p_total)::integer
       where id = p_customer_id
      returning balance into v_balance;
    end if;

    if v_balance is null then
      select balance into v_balance from customers where id = p_customer_id;
      if v_balance is null then
        raise exception 'unknown customer %', p_customer_id;
      end if;
    end if;

    return json_build_object('balance', v_balance, 'applied', true);
  end if;

  return json_build_object('balance', null, 'applied', true);
end;
$$;
