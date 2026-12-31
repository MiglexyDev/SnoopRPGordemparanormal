create table public.profiles(id uuid primary key references auth.users on delete cascade, display_name text not null check(char_length(display_name) between 1 and 40));
create table public.campaigns(id uuid primary key default gen_random_uuid(), owner_id uuid not null default auth.uid() references public.profiles,
  name text not null check(char_length(name) between 1 and 80), description text not null default '',
  status text not null default 'ativa' check(status in('ativa','pausada','arquivada')), created_at timestamptz not null default now());
create table public.campaign_members(campaign_id uuid references public.campaigns on delete cascade, user_id uuid references public.profiles on delete cascade,
  role text not null default 'jogador' check(role in('proprietario','mestre','jogador','espectador')), primary key(campaign_id,user_id));
create index on public.campaign_members(user_id);
create table public.invitations(code text primary key default substr(replace(gen_random_uuid()::text,'-',''),1,12),
  campaign_id uuid not null references public.campaigns on delete cascade, expires_at timestamptz default now()+interval '7 days',
  max_uses int not null default 15, uses int not null default 0, revoked boolean not null default false);

create function public.role_in(c uuid) returns text language sql stable security definer set search_path='' as
$$ select role from public.campaign_members where campaign_id=c and user_id=auth.uid() $$;
create function public.shares_campaign(u uuid) returns boolean language sql stable security definer set search_path='' as
$$ select exists(select 1 from public.campaign_members a join public.campaign_members b using(campaign_id) where a.user_id=auth.uid() and b.user_id=u) $$;

create function public.on_new_user() returns trigger language plpgsql security definer set search_path='' as $$ begin
  insert into public.profiles values(new.id, left(coalesce(nullif(trim(new.raw_user_meta_data->>'display_name'),''),'Agente'),40)); return new; end $$;
create trigger on_new_user after insert on auth.users for each row execute function public.on_new_user();
create function public.on_new_campaign() returns trigger language plpgsql security definer set search_path='' as $$ begin
  insert into public.campaign_members values(new.id,new.owner_id,'proprietario'); return new; end $$;
create trigger on_new_campaign after insert on public.campaigns for each row execute function public.on_new_campaign();

alter table public.profiles enable row level security;
alter table public.campaigns enable row level security;
alter table public.campaign_members enable row level security;
alter table public.invitations enable row level security;

revoke update on public.profiles, public.campaigns, public.campaign_members, public.invitations from anon, authenticated;
grant update(display_name) on public.profiles to authenticated;
grant update(name,description,status) on public.campaigns to authenticated;
grant update(role) on public.campaign_members to authenticated;
grant update(revoked) on public.invitations to authenticated;

create policy p_read on public.profiles for select to authenticated using(id=auth.uid() or public.shares_campaign(id));
create policy p_edit on public.profiles for update to authenticated using(id=auth.uid());
create policy c_read on public.campaigns for select to authenticated using(owner_id=auth.uid() or public.role_in(id) is not null);
create policy c_new on public.campaigns for insert to authenticated with check(owner_id=auth.uid());
create policy c_edit on public.campaigns for update to authenticated using(public.role_in(id) in('proprietario','mestre'));
create policy m_read on public.campaign_members for select to authenticated using(public.role_in(campaign_id) is not null);
create policy m_role on public.campaign_members for update to authenticated
  using(public.role_in(campaign_id)='proprietario' and role<>'proprietario') with check(role<>'proprietario');
create policy m_del on public.campaign_members for delete to authenticated
  using(role<>'proprietario' and (user_id=auth.uid() or public.role_in(campaign_id)='proprietario'));
create policy i_all on public.invitations for all to authenticated
  using(public.role_in(campaign_id) in('proprietario','mestre')) with check(public.role_in(campaign_id) in('proprietario','mestre'));

create function public.invite_preview(p_code text) returns text language sql stable security definer set search_path='' as
$$ select c.name from public.invitations i join public.campaigns c on c.id=i.campaign_id
   where i.code=p_code and not i.revoked and i.uses<i.max_uses and (i.expires_at is null or i.expires_at>now()) $$;
create function public.accept_invite(p_code text) returns void language plpgsql security definer set search_path='' as $$
declare i public.invitations; n int; begin
  if auth.uid() is null then raise exception 'Entre na sua conta'; end if;
  select * into i from public.invitations where code=p_code for update;
  if i.code is null or i.revoked or i.uses>=i.max_uses or i.expires_at<=now() then raise exception 'Convite inválido ou expirado'; end if;
  insert into public.campaign_members(campaign_id,user_id) values(i.campaign_id,auth.uid()) on conflict do nothing;
  get diagnostics n = row_count;
  update public.invitations set uses=uses+n where code=p_code;
end $$;
