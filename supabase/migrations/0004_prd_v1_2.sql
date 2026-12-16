-- PRD v1.2 alignment: expected payday days 1..31 and at most one split rule per destination.
alter table profiles drop constraint if exists profiles_payday_day_check;
alter table profiles add constraint profiles_payday_day_check check (payday_day between 1 and 31);

create unique index if not exists one_rule_per_wallet on split_rules(wallet_id) where wallet_id is not null;
create unique index if not exists one_rule_per_beneficiary on split_rules(beneficiary_id) where beneficiary_id is not null;
