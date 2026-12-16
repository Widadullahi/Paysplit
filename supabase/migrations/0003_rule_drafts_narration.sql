-- Rules can be saved as drafts (not run until activated); beneficiaries carry a payment narration.
alter table split_rules add column if not exists draft boolean not null default false;
alter table beneficiaries add column if not exists narration text check (narration is null or char_length(narration) <= 80);
