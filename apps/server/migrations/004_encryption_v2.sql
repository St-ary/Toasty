alter table vault_items
  add column if not exists encryption_version integer not null default 1;

alter table vault_items
  drop constraint if exists vault_items_encryption_version_check;

alter table vault_items
  add constraint vault_items_encryption_version_check
  check (encryption_version in (1, 2));
