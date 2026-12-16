-- PaySplit core schema. All money is stored as integer minor units (kobo / cents).
-- The ledger is double-entry, append-only; balances are always derived from it.

create extension if not exists pgcrypto;

-- ───────── profiles ─────────
create table profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  first_name text not null default '',
  last_name text not null default '',
  phone text,
  country text not null default 'NG',
  currency text not null default 'NGN',
  role text not null default 'user' check (role in ('user','admin')),
  kyc_status text not null default 'not_started'
    check (kyc_status in ('not_started','pending','in_review','approved','rejected')),
  tier int not null default 0 check (tier between 0 and 2),
  employer text,
  monthly_salary_minor bigint not null default 0 check (monthly_salary_minor >= 0),
  payday_day int not null default 25 check (payday_day between 1 and 28),
  pay_cycle_mode text not null default 'each_payin' check (pay_cycle_mode in ('each_payin','fixed_day')),
  timezone text not null default 'Africa/Lagos',
  notif_prefs jsonb not null default '{"email":true,"push":true,"sms":false}',
  created_at timestamptz not null default now()
);

-- ───────── KYC ─────────
create table kyc_verifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  provider text not null,
  track text not null check (track in ('NG','GLOBAL')),
  provider_ref text,
  step text not null default 'identity' check (step in ('identity','liveness')),
  status text not null default 'pending' check (status in ('pending','in_review','approved','rejected')),
  id_type text,
  id_last4 text,            -- never store full NIN/BVN
  result jsonb not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on kyc_verifications(user_id);

-- ───────── ledger ─────────
create table ledger_accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references profiles(id) on delete cascade,  -- null = system account
  kind text not null check (kind in ('collection','wallet','transit','external')),
  name text not null,
  currency text not null default 'NGN',
  created_at timestamptz not null default now()
);
create index on ledger_accounts(user_id);
create unique index one_collection_per_user on ledger_accounts(user_id, currency) where kind = 'collection';
create unique index one_transit_per_user on ledger_accounts(user_id, currency) where kind = 'transit';
create unique index one_external_per_currency on ledger_accounts(currency) where kind = 'external' and user_id is null;

create table journal_entries (
  id uuid primary key default gen_random_uuid(),
  idempotency_key text not null unique,
  kind text not null,
  memo text,
  meta jsonb not null default '{}',
  created_at timestamptz not null default now()
);

-- amount_minor is signed: positive = credit to the account, negative = debit. An entry's lines sum to zero.
create table journal_lines (
  id bigint generated always as identity primary key,
  entry_id uuid not null references journal_entries(id),
  account_id uuid not null references ledger_accounts(id),
  amount_minor bigint not null check (amount_minor <> 0)
);
create index on journal_lines(entry_id);
create index on journal_lines(account_id);

create function forbid_mutation() returns trigger language plpgsql set search_path = public as $$
begin raise exception 'ledger rows are immutable'; end $$;
create trigger journal_entries_immutable before update or delete on journal_entries
  for each row execute function forbid_mutation();
create trigger journal_lines_immutable before update or delete on journal_lines
  for each row execute function forbid_mutation();

-- Atomically post a balanced entry. p_lines = [{"account_id": "...", "amount_minor": 123}, ...]
-- Idempotent on p_key: replays return the original entry id and write nothing.
create function post_journal(p_key text, p_kind text, p_memo text, p_lines jsonb, p_meta jsonb default '{}')
returns uuid language plpgsql set search_path = public as $$
declare
  v_id uuid;
  v_sum bigint;
  v_ccy int;
begin
  select id into v_id from journal_entries where idempotency_key = p_key;
  if v_id is not null then return v_id; end if;

  select coalesce(sum((l->>'amount_minor')::bigint), 0) into v_sum from jsonb_array_elements(p_lines) l;
  if v_sum <> 0 then raise exception 'unbalanced journal entry (sum=%)', v_sum; end if;
  if jsonb_array_length(p_lines) < 2 then raise exception 'entry needs at least two lines'; end if;

  select count(distinct a.currency) into v_ccy
    from jsonb_array_elements(p_lines) l join ledger_accounts a on a.id = (l->>'account_id')::uuid;
  if v_ccy <> 1 then raise exception 'entry must be single-currency'; end if;

  begin
    insert into journal_entries(idempotency_key, kind, memo, meta)
      values (p_key, p_kind, p_memo, p_meta) returning id into v_id;
  exception when unique_violation then
    select id into v_id from journal_entries where idempotency_key = p_key;
    return v_id;
  end;

  insert into journal_lines(entry_id, account_id, amount_minor)
    select v_id, (l->>'account_id')::uuid, (l->>'amount_minor')::bigint from jsonb_array_elements(p_lines) l;
  return v_id;
end $$;

create view account_balances with (security_invoker = true) as
  select a.id as account_id, a.user_id, a.kind, a.name, a.currency,
         coalesce(sum(l.amount_minor), 0)::bigint as balance_minor
  from ledger_accounts a left join journal_lines l on l.account_id = a.id
  group by a.id;

-- ───────── product tables ─────────
create table virtual_accounts (
  user_id uuid primary key references profiles(id) on delete cascade,
  provider text not null,
  provider_ref text,
  account_number text not null,
  account_name text not null,
  bank_name text not null,
  created_at timestamptz not null default now()
);

create table wallets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  ledger_account_id uuid not null references ledger_accounts(id),
  name text not null,
  category text not null default 'Savings',
  color text not null default 'green',
  target_minor bigint check (target_minor is null or target_minor > 0),
  archived boolean not null default false,
  created_at timestamptz not null default now()
);
create index on wallets(user_id);

create table beneficiaries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  name text not null,
  kind text not null default 'person' check (kind in ('person','business')),
  bank_code text not null,
  bank_name text not null,
  account_number text not null,
  account_name text not null,
  category text not null default 'Family Support',
  archived boolean not null default false,
  created_at timestamptz not null default now()
);
create index on beneficiaries(user_id);

create table split_rules (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  name text not null,
  priority int not null default 10,
  dest_type text not null check (dest_type in ('wallet','beneficiary')),
  wallet_id uuid references wallets(id),
  beneficiary_id uuid references beneficiaries(id),
  method text not null check (method in ('fixed','percent')),
  value bigint not null check (value > 0),   -- fixed: minor units; percent: basis points (1500 = 15%)
  active boolean not null default true,
  created_at timestamptz not null default now(),
  check ((dest_type = 'wallet' and wallet_id is not null and beneficiary_id is null)
      or (dest_type = 'beneficiary' and beneficiary_id is not null and wallet_id is null)),
  check (method <> 'percent' or value <= 10000)
);
create index on split_rules(user_id);

create table pay_ins (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  amount_minor bigint not null check (amount_minor > 0),
  currency text not null default 'NGN',
  source text not null default 'Salary',
  provider text not null,
  provider_ref text not null,
  status text not null default 'held' check (status in ('held','splitting','split')),
  ledger_entry_id uuid references journal_entries(id),
  received_at timestamptz not null default now(),
  unique (provider, provider_ref)
);
create index on pay_ins(user_id, status);

create table split_runs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  run_key text not null unique,   -- one run per pay-in / cycle / manual request, ever
  trigger text not null check (trigger in ('payin','cycle','manual')),
  base_minor bigint not null,
  status text not null default 'running'
    check (status in ('running','completed','partial','failed','insufficient_funds')),
  summary jsonb not null default '{}',
  created_at timestamptz not null default now(),
  finished_at timestamptz
);
create index on split_runs(user_id, created_at desc);

alter table pay_ins add column split_run_id uuid references split_runs(id);

create table transfers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  run_id uuid not null references split_runs(id),
  rule_id uuid references split_rules(id) on delete set null,
  rule_name text not null,
  dest_type text not null check (dest_type in ('wallet','beneficiary')),
  wallet_id uuid references wallets(id),
  beneficiary_id uuid references beneficiaries(id),
  dest_label text not null,
  category text not null default 'Savings',
  amount_minor bigint not null check (amount_minor > 0),
  status text not null default 'pending' check (status in ('pending','success','failed','retrying')),
  attempts int not null default 0,
  reference text not null unique,         -- current provider reference
  provider_ref text,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (run_id, rule_id)
);
create index on transfers(user_id, created_at desc);
create index on transfers(status);

-- every provider reference ever used for a transfer (retries use fresh references: Monnify D05)
create table transfer_attempts (
  reference text primary key,
  transfer_id uuid not null references transfers(id) on delete cascade,
  attempt int not null,
  created_at timestamptz not null default now()
);

-- ───────── cross-cutting ─────────
create table notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  type text not null,
  title text not null,
  body text not null default '',
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index on notifications(user_id, created_at desc);

create table audit_log (
  id bigint generated always as identity primary key,
  user_id uuid,
  action text not null,
  entity text,
  entity_id text,
  meta jsonb not null default '{}',
  ip text,
  created_at timestamptz not null default now()
);
create index on audit_log(user_id, created_at desc);
create trigger audit_immutable before update or delete on audit_log
  for each row execute function forbid_mutation();

create table webhook_events (
  id bigint generated always as identity primary key,
  provider text not null,
  event_id text not null,
  event_type text not null,
  payload jsonb not null,
  processed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (provider, event_id)
);

create table reconciliation_issues (
  id uuid primary key default gen_random_uuid(),
  transfer_id uuid references transfers(id),
  kind text not null,
  detail jsonb not null default '{}',
  resolved boolean not null default false,
  created_at timestamptz not null default now()
);

create table rate_limits (
  key text primary key,
  window_start timestamptz not null,
  hits int not null
);

-- returns true when the call is allowed
create function hit_rate_limit(p_key text, p_window_seconds int, p_max int) returns boolean
language plpgsql set search_path = public as $$
declare v_hits int;
begin
  insert into rate_limits(key, window_start, hits) values (p_key, now(), 1)
  on conflict (key) do update
    set hits = case when rate_limits.window_start < now() - make_interval(secs => p_window_seconds) then 1 else rate_limits.hits + 1 end,
        window_start = case when rate_limits.window_start < now() - make_interval(secs => p_window_seconds) then now() else rate_limits.window_start end
  returning hits into v_hits;
  return v_hits <= p_max;
end $$;

-- ───────── row level security (defense in depth: the app talks to the DB via server-side code) ─────────
do $$
declare t text;
begin
  foreach t in array array['profiles','kyc_verifications','ledger_accounts','journal_entries','journal_lines','virtual_accounts',
    'wallets','beneficiaries','split_rules','pay_ins','split_runs','transfers','transfer_attempts','notifications','audit_log',
    'webhook_events','reconciliation_issues','rate_limits'] loop
    execute format('alter table %I enable row level security', t);
  end loop;
end $$;
-- No policies on webhook_events / rate_limits / reconciliation_issues / transfer_attempts / journal_*: service role only.
create policy own_profile on profiles for select using (id = auth.uid());
create policy own_kyc on kyc_verifications for select using (user_id = auth.uid());
create policy own_accounts on ledger_accounts for select using (user_id = auth.uid());
create policy own_va on virtual_accounts for select using (user_id = auth.uid());
create policy own_wallets on wallets for select using (user_id = auth.uid());
create policy own_benef on beneficiaries for select using (user_id = auth.uid());
create policy own_rules on split_rules for select using (user_id = auth.uid());
create policy own_payins on pay_ins for select using (user_id = auth.uid());
create policy own_runs on split_runs for select using (user_id = auth.uid());
create policy own_transfers on transfers for select using (user_id = auth.uid());
create policy own_notifs on notifications for select using (user_id = auth.uid());
create policy own_audit on audit_log for select using (user_id = auth.uid());

-- Money-moving and rate-limit functions are server-only: never callable through the public API with anon/user keys.
revoke execute on function post_journal(text, text, text, jsonb, jsonb) from public, anon, authenticated;
revoke execute on function hit_rate_limit(text, int, int) from public, anon, authenticated;
grant execute on function post_journal(text, text, text, jsonb, jsonb) to service_role;
grant execute on function hit_rate_limit(text, int, int) to service_role;
