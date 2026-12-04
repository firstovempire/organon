-- Таблица документов «Органона»: одна строка = один файл data/<name>.json.
-- Выполнить один раз в Supabase → SQL Editor.
create table if not exists public.docs (
  owner uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (name in ('state', 'entries', 'topoi', 'my-materials', 'feedback')),
  body jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (owner, name)
);

alter table public.docs enable row level security;

-- Читать и писать можно только свои строки; без входа запросы не видят ничего
drop policy if exists "docs owner" on public.docs;
create policy "docs owner" on public.docs
  for all to authenticated
  using (owner = auth.uid())
  with check (owner = auth.uid());

revoke all on public.docs from anon;
grant select, insert, update, delete on public.docs to authenticated;
