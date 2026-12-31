-- Rode depois do 002. Pode rodar mais de uma vez.
alter table public.campaigns add column if not exists photo text;
grant update(photo) on public.campaigns to authenticated;
create table if not exists public.admins(user_id uuid primary key references auth.users on delete cascade);
create table if not exists public.site_pages(slug text primary key, blocks jsonb not null default '[]');
alter table public.admins enable row level security;
alter table public.site_pages enable row level security;
revoke insert, update, delete, truncate on public.admins from anon, authenticated;
grant select on public.admins to authenticated;
grant select on public.site_pages to anon, authenticated;
grant insert, update on public.site_pages to authenticated;
drop policy if exists ad_read on public.admins;
drop policy if exists sp_read on public.site_pages;
drop policy if exists sp_edit on public.site_pages;
create policy ad_read on public.admins for select to authenticated using(user_id=auth.uid());
create policy sp_read on public.site_pages for select using(true);
create policy sp_edit on public.site_pages for all to authenticated
  using(exists(select 1 from public.admins where user_id=auth.uid()))
  with check(exists(select 1 from public.admins where user_id=auth.uid()));
notify pgrst, 'reload schema';
