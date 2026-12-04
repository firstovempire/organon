-- Режим наблюдателя: без входа можно ЧИТАТЬ документы владельца, но не менять.
-- Выполнить один раз в Supabase → SQL Editor (после schema.sql).
grant select on public.docs to anon;

drop policy if exists "docs observer read" on public.docs;
create policy "docs observer read" on public.docs
  for select to anon
  using (owner = '1d765755-fb49-4c97-9876-0b2ebcebc37c');
