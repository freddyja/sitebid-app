# SiteBid cloud sync setup

Cloud sync ships **off**. `src/cloud-sync.js` has `enabled: false` and empty `url` and `anonKey`. Do not commit a real URL or key. After the backend is approved, set those values in the deployment environment and flip `enabled` only in a private config, not in a public source file.

The design is one jobs table. The signed-in user id is the owner. Last write wins. When two devices save the same job, the older copy is kept as a conflict row the user can open. Sign-in is an email magic link.

## Table

```sql
create table public.jobs (
  id text not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  saved_at timestamptz not null default now(),
  data jsonb not null,
  primary key (user_id, id)
);

create table public.job_conflicts (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  job_id text not null,
  saved_at timestamptz not null,
  data jsonb not null,
  created_at timestamptz not null default now()
);

alter table public.jobs enable row level security;
alter table public.job_conflicts enable row level security;

create policy jobs_owner on public.jobs
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy conflicts_owner on public.job_conflicts
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
```

## Last write wins

On save, if the row's `saved_at` is newer than the copy being written, insert the incoming copy into `job_conflicts` and leave the newer row in `jobs`. Otherwise update `jobs`. The app shows the conflict the same way a file restore does: newer and older, and the user picks one.
