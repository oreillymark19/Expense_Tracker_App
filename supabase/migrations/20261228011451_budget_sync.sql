-- Budget sync (ADR-0002): one budget document per user, plus web-only expense tags.
-- Each user can only see and change their own rows; anon has no access.

-- One BudgetData document per user, saved with a revision check:
--   update budget_documents set data = ..., revision = base + 1
--   where user_id = auth.uid() and revision = base
create table public.budget_documents (
  user_id uuid primary key references auth.users (id) on delete cascade,
  data jsonb not null,
  revision integer not null check (revision >= 1),
  updated_at timestamptz not null default now()
);

alter table public.budget_documents enable row level security;

-- Tags live outside the document, keyed by expense id, so a phone saving the
-- whole document can never wipe them. Tags on deleted expenses are ignored.
create table public.expense_tags (
  user_id uuid not null references auth.users (id) on delete cascade,
  expense_id text not null,
  tag text not null check (length(trim(tag)) > 0),
  primary key (user_id, expense_id, tag)
);

alter table public.expense_tags enable row level security;

-- Table privileges: only signed-in users, never anon. RLS below limits them to
-- their own rows. Explicit grants so this does not depend on project defaults.
revoke all on table public.budget_documents from anon, authenticated;
revoke all on table public.expense_tags from anon, authenticated;
grant select, insert, update, delete on table public.budget_documents to authenticated;
grant select, insert, update, delete on table public.expense_tags to authenticated;

-- budget_documents policies
create policy "Users can read their own budget document"
  on public.budget_documents for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users can create their own budget document"
  on public.budget_documents for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Users can update their own budget document"
  on public.budget_documents for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Users can delete their own budget document"
  on public.budget_documents for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- expense_tags policies
create policy "Users can read their own expense tags"
  on public.expense_tags for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users can create their own expense tags"
  on public.expense_tags for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Users can update their own expense tags"
  on public.expense_tags for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Users can delete their own expense tags"
  on public.expense_tags for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- Keep updated_at current on every save.
create function public.set_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

revoke execute on function public.set_updated_at() from public, anon, authenticated;

create trigger budget_documents_set_updated_at
  before update on public.budget_documents
  for each row
  execute function public.set_updated_at();

-- Every save must move the revision on by exactly one (ADR-0002), so an update
-- without the `where revision = base` check can't overwrite a newer copy by
-- reusing or skipping a revision. A deliberate "keep this device's copy" saves
-- as the server revision + 1, which this allows.
create function public.enforce_revision_step()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if new.revision <> old.revision + 1 then
    raise exception 'budget_documents revision must go from % to %, not %',
      old.revision, old.revision + 1, new.revision
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

revoke execute on function public.enforce_revision_step() from public, anon, authenticated;

create trigger budget_documents_enforce_revision_step
  before update on public.budget_documents
  for each row
  execute function public.enforce_revision_step();
