# Supabase

The backend for syncing the budget (see `docs/adr/0002-budget-syncs-as-one-document.md`). There is one Supabase project. Development data lives in a separate `+dev` account in the same project, and row-level security keeps it apart from the real budget; development builds only sync with a `+dev` account.

- `budget_documents`: one row per user holding the whole `BudgetData` document, with a `revision` number for the revision-checked save.
- `expense_tags`: web-only tags, keyed by `(user_id, expense_id, tag)`.

Row-level security is on for both tables: a signed-in user can only read and write rows where `user_id` is their own id. The `anon` role has no access at all.

## Applying migrations

There is no separate dev project, so a migration goes straight to the real data. Test it locally first: with the Supabase CLI's local stack (`npx supabase start`, needs Docker) or an in-memory Postgres such as PGlite.

### With the Supabase CLI

```bash
npx supabase login
npx supabase link --project-ref <project-ref>
npx supabase db push --dry-run   # shows which migrations would run
npx supabase db push
```

The project ref is in the project's dashboard URL. The CLI records applied migrations in `supabase_migrations.schema_migrations`, so `db push` only runs new ones.

### Without the CLI

Open the project's **SQL Editor** in the Supabase dashboard, paste the contents of the migration file and run it. Do this once per migration, in filename order. Migrations applied this way are not recorded for the CLI, so pick one method and stick with it.

## Adding a migration

Create `migrations/<YYYYMMDDHHmmss>_<description>.sql` (UTC timestamp), or run `npx supabase migration new <description>`. Never edit a migration that has already been applied; add a new one. Any new table must enable row-level security in the same migration that creates it.

## Keys

Only the project URL and the public anon key go in the apps. The service-role key bypasses row-level security: never commit it or put it in a client-side env file (`EXPO_PUBLIC_*`, `VITE_*`).
