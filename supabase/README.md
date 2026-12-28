# Supabase

The backend for syncing the budget (see `docs/adr/0002-budget-syncs-as-one-document.md`). There are two Supabase projects, **dev** and **prod**, and both get the same migrations from `migrations/`.

- `budget_documents`: one row per user holding the whole `BudgetData` document, with a `revision` number for the revision-checked save.
- `expense_tags`: web-only tags, keyed by `(user_id, expense_id, tag)`.

Row-level security is on for both tables: a signed-in user can only read and write rows where `user_id` is their own id. The `anon` role has no access at all.

## Applying migrations

Apply each new migration to **dev** first, check it, then to **prod**.

### With the Supabase CLI

```bash
npx supabase login
npx supabase link --project-ref <dev-project-ref>
npx supabase db push --dry-run   # shows which migrations would run
npx supabase db push
```

Then repeat `link` and `db push` with the prod project ref. The project ref is in the project's dashboard URL. The CLI records applied migrations in `supabase_migrations.schema_migrations`, so `db push` only runs new ones.

### Without the CLI

Open the project's **SQL Editor** in the Supabase dashboard, paste the contents of the migration file and run it. Do this once per migration, in filename order, on each project. Migrations applied this way are not recorded for the CLI, so pick one method per project and stick with it.

## Adding a migration

Create `migrations/<YYYYMMDDHHmmss>_<description>.sql` (UTC timestamp), or run `npx supabase migration new <description>`. Never edit a migration that has already been applied; add a new one. Any new table must enable row-level security in the same migration that creates it.

## Keys

Only the project URL and the public anon key go in the apps. The service-role key bypasses row-level security: never commit it or put it in a client-side env file (`EXPO_PUBLIC_*`, `VITE_*`).
