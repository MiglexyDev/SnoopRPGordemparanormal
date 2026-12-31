-- S.N.O.O.P: fichas, homebrew, combate e rolagem no servidor.
-- Rode no SQL Editor do Supabase DEPOIS do 001_base.sql. Pode rodar mais de uma vez.

create table if not exists public.characters(id uuid primary key default gen_random_uuid());
alter table public.characters
  add column if not exists campaign_id uuid references public.campaigns on delete cascade,
  add column if not exists owner_id uuid default auth.uid() references public.profiles,
  add column if not exists name text,
  add column if not exists data jsonb not null default '{}',
  add column if not exists version int not null default 1,
  add column if not exists archived boolean not null default false,
  add column if not exists created_at timestamptz not null default now();

create table if not exists public.homebrew(id uuid primary key default gen_random_uuid());
alter table public.homebrew
  add column if not exists campaign_id uuid references public.campaigns on delete cascade,
  add column if not exists kind text,
  add column if not exists name text,
  add column if not exists data jsonb not null default '{}';

create table if not exists public.combats(campaign_id uuid primary key references public.campaigns on delete cascade);
alter table public.combats add column if not exists state jsonb not null default '{}';

create table if not exists public.dice_rolls(
  id bigint generated always as identity primary key,
  campaign_id uuid not null references public.campaigns on delete cascade,
  character_id uuid references public.characters on delete set null,
  user_id uuid not null,
  who text not null,
  color text not null default '#a57ce8',
  label text not null,
  dice int[] not null,
  bonus int not null default 0,
  total int not null,
  keep text,                      -- 'alto', 'baixo' ou nulo (soma tudo)
  crit boolean not null default false,
  detail text not null default '',
  hidden boolean not null default false,
  created_at timestamptz not null default now());
create index if not exists dice_rolls_campaign on public.dice_rolls(campaign_id, id desc);

-- ---------- permissões ----------
do $$ declare p record; begin
  for p in select policyname, tablename from pg_policies where schemaname='public'
    and tablename in ('characters','homebrew','combats','dice_rolls') loop
    execute format('drop policy %I on public.%I', p.policyname, p.tablename);
  end loop;
end $$;

alter table public.characters enable row level security;
alter table public.homebrew enable row level security;
alter table public.combats enable row level security;
alter table public.dice_rolls enable row level security;

revoke update on public.characters from anon, authenticated;
grant select, insert on public.characters to authenticated;
grant update(name, data, version, archived) on public.characters to authenticated;
grant select, insert, update, delete on public.homebrew, public.combats to authenticated;
revoke insert, update, delete, truncate on public.dice_rolls from anon, authenticated;
grant select on public.dice_rolls to authenticated;

create policy ch_read on public.characters for select to authenticated
  using(public.role_in(campaign_id) is not null);
create policy ch_new on public.characters for insert to authenticated
  with check(owner_id=auth.uid() and public.role_in(campaign_id) in('proprietario','mestre','jogador'));
create policy ch_edit on public.characters for update to authenticated
  using((owner_id=auth.uid() and public.role_in(campaign_id) in('proprietario','mestre','jogador'))
        or public.role_in(campaign_id) in('proprietario','mestre'));
create policy hb_all on public.homebrew for all to authenticated
  using(public.role_in(campaign_id) in('proprietario','mestre'))
  with check(public.role_in(campaign_id) in('proprietario','mestre'));
create policy cb_all on public.combats for all to authenticated
  using(public.role_in(campaign_id) in('proprietario','mestre'))
  with check(public.role_in(campaign_id) in('proprietario','mestre'));
create policy dr_read on public.dice_rolls for select to authenticated
  using(public.role_in(campaign_id) is not null
        and (not hidden or user_id=auth.uid() or public.role_in(campaign_id) in('proprietario','mestre')));

-- ---------- funções antigas (qualquer assinatura) ----------
do $$ declare f record; begin
  for f in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where n.nspname='public' and p.proname in
    ('roll_free','roll_skill','roll_action','roll_init','roll_enemy','roll_enemy_test',
     '_int','_roll_expr','_roll_test','_attr_of','_char_for_roll','_log_roll','_skill_bonus') loop
    execute 'drop function '||f.sig;
  end loop;
end $$;

-- ---------- auxiliares ----------
create function public._int(t text, def int default 0) returns int language sql immutable set search_path='' as
$$ select case when t ~ '^-?\d{1,6}$' then t::int else def end $$;

-- Expressão do tipo 2d6+1d4+3. p_mult multiplica a QUANTIDADE de dados (crítico).
create function public._roll_expr(p_expr text, p_mult int default 1,
  out dice int[], out bonus int, out total int) language plpgsql volatile set search_path='' as $$
declare e text := lower(regexp_replace(coalesce(p_expr,''),'\s','','g')); m text[]; q int; s int; sg int; r int; n int := 0;
begin
  e := replace(replace(e,'+-','-'),'-+','-');
  if length(e)>60 or e !~ '^[+-]?(\d{0,3}d\d{1,4}|\d{1,4})([+-](\d{0,3}d\d{1,4}|\d{1,4}))*$' then
    raise exception 'Expressão de dados inválida: %', p_expr; end if;
  dice := '{}'; bonus := 0; total := 0;
  for m in select regexp_matches(e,'([+-]?)(\d*)(d?)(\d*)','g') loop
    continue when m[2]='' and m[3]='' and m[4]='';
    sg := case when m[1]='-' then -1 else 1 end;
    if m[3]='d' then
      q := public._int(m[2],1) * p_mult; s := public._int(m[4],0);
      n := n + q;
      if s<2 or s>1000 or n>100 then raise exception 'Dados demais ou faces inválidas'; end if;
      for i in 1..q loop
        r := floor(random()*s)::int + 1; dice := dice || (sg*r); total := total + sg*r;
      end loop;
    else
      r := sg * public._int(m[2]||m[4],0); bonus := bonus + r; total := total + r;
    end if;
  end loop;
end $$;

-- Teste de Ordem: rola N d20 e fica com o maior; com 0 ou menos, rola 2-N e fica com o menor.
create function public._roll_test(p_qtd int, p_bonus int,
  out dice int[], out kept int, out total int, out keep text) language plpgsql volatile set search_path='' as $$
declare n int := case when p_qtd>0 then p_qtd else 2-p_qtd end; r int;
begin
  n := least(n,20); keep := case when p_qtd>0 then 'alto' else 'baixo' end; dice := '{}';
  for i in 1..n loop
    r := floor(random()*20)::int + 1; dice := dice || r;
    if kept is null or (keep='alto' and r>kept) or (keep='baixo' and r<kept) then kept := r; end if;
  end loop;
  total := kept + p_bonus;
end $$;

create function public._attr_of(p_skill text) returns text language sql immutable set search_path='' as $$
  select case
    when p_skill in ('AGI','FOR','INT','PRE','VIG') then p_skill
    when p_skill in ('Acrobacia','Crime','Furtividade','Iniciativa','Pilotagem','Pontaria','Reflexos') then 'AGI'
    when p_skill in ('Atletismo','Luta') then 'FOR'
    when p_skill in ('Atualidades','Ciências','Investigação','Medicina','Ocultismo','Profissão','Sobrevivência','Tática','Tecnologia') then 'INT'
    when p_skill in ('Adestramento','Artes','Diplomacia','Enganação','Intimidação','Intuição','Percepção','Religião','Vontade') then 'PRE'
    when p_skill='Fortitude' then 'VIG' end $$;

-- Treino + outros, com -5 nas perícias de carga se estiver sobrecarregado.
create function public._skill_bonus(d jsonb, p_skill text) returns int language plpgsql stable set search_path='' as $$
declare b int; peso int; f int; lim int; begin
  if p_skill in ('AGI','FOR','INT','PRE','VIG') then return 0; end if;
  b := public._int(d->'skills'->>p_skill) + public._int(d->'outros'->>p_skill);
  if p_skill in ('Acrobacia','Crime','Furtividade') then
    select coalesce(sum(public._int(a->>'spaces')),0) into peso
      from jsonb_array_elements(coalesce(d->'acts','[]'::jsonb)) a;
    f := public._int(d->'attr'->>'FOR',1);
    lim := case when f>0 then 5*f else 2 end + public._int(d->'res'->>'Carga extra');
    if peso>lim then b := b-5; end if;
  end if;
  return b;
end $$;

create function public._char_for_roll(p_char uuid) returns public.characters
language plpgsql stable security definer set search_path='' as $$
declare c public.characters; r text; begin
  select * into c from public.characters where id=p_char;
  r := public.role_in(c.campaign_id);
  if c.id is null or r is null or r='espectador' or (c.owner_id<>auth.uid() and r not in('proprietario','mestre')) then
    raise exception 'Sem permissão para rolar por este personagem'; end if;
  return c;
end $$;

create function public._log_roll(p_campaign uuid, p_char uuid, p_color text, p_label text, p_dice int[],
  p_bonus int, p_total int, p_keep text, p_crit boolean, p_detail text, p_hidden boolean)
returns void language sql volatile security definer set search_path='' as $$
  insert into public.dice_rolls(campaign_id,character_id,user_id,who,color,label,dice,bonus,total,keep,crit,detail,hidden)
  values(p_campaign,p_char,auth.uid(),
    coalesce((select display_name from public.profiles where id=auth.uid()),'Agente'),
    case when p_color ~ '^#[0-9a-fA-F]{6}$' then p_color else '#a57ce8' end,
    left(p_label,120),p_dice,p_bonus,p_total,p_keep,p_crit,p_detail,coalesce(p_hidden,false)) $$;

-- ---------- rolagens chamadas pelo site ----------
create function public.roll_skill(p_char uuid, p_skill text, p_hidden boolean default false,
  p_dados int default 0, p_mod int default 0) returns void
language plpgsql volatile security definer set search_path='' as $$
declare c public.characters := public._char_for_roll(p_char); at text := public._attr_of(p_skill);
  b int; t record; begin
  if at is null then raise exception 'Perícia desconhecida'; end if;
  b := public._skill_bonus(c.data,p_skill) + coalesce(p_mod,0);
  select * into t from public._roll_test(public._int(c.data->'attr'->>at,1) + coalesce(p_dados,0), b);
  perform public._log_roll(c.campaign_id,c.id,c.data->>'color',c.name||': '||p_skill,
    t.dice,b,t.total,t.keep,t.kept=20,'',p_hidden);
end $$;

-- Ataque/ritual/item: teste (se tiver perícia) e depois o dano. Crítico multiplica os dados de dano.
create function public.roll_action(p_char uuid, p_index int, p_hidden boolean default false,
  p_dados int default 0, p_mod int default 0) returns void
language plpgsql volatile security definer set search_path='' as $$
declare c public.characters := public._char_for_roll(p_char); a jsonb; sk text; at text; nome text;
  b int; t record; d record; crit boolean := false; threat int := 20; mult int := 2; txt text; extra int := 0; begin
  a := c.data->'acts'->p_index;
  if a is null then raise exception 'Ação não encontrada (salve a ficha e tente de novo)'; end if;
  nome := coalesce(nullif(a->>'name',''),'Sem nome'); sk := nullif(a->>'skill','');
  txt := lower(replace(coalesce(a->>'crit',''),' ',''));
  if txt ~ '^\d{1,2}' then threat := public._int(substring(txt from '^\d{1,2}'),20); end if;
  if txt ~ 'x\d' then mult := least(public._int(substring(txt from 'x(\d)'),2),10); end if;
  if sk is not null and public._attr_of(sk) is not null then
    at := public._attr_of(sk);
    b := public._skill_bonus(c.data,sk) + public._int(a->>'bonus') + coalesce(p_mod,0);
    select * into t from public._roll_test(public._int(c.data->'attr'->>at,1) + coalesce(p_dados,0), b);
    crit := t.kept >= threat;
    perform public._log_roll(c.campaign_id,c.id,c.data->>'color',c.name||': '||nome||' (ataque)',
      t.dice,b,t.total,t.keep,crit,sk,p_hidden);
  end if;
  if nullif(trim(a->>'dice'),'') is not null then
    if nullif(a->>'attr','') is not null then extra := public._int(c.data->'attr'->>(a->>'attr'),1); end if;
    select * into d from public._roll_expr(a->>'dice', case when crit then mult else 1 end);
    perform public._log_roll(c.campaign_id,c.id,c.data->>'color',
      c.name||': '||nome||case when sk is not null then ' (dano)' else '' end,
      d.dice,d.bonus+extra,d.total+extra,null,false,
      trim(coalesce(a->>'dtype','')||case when crit then ' · CRÍTICO x'||mult else '' end),p_hidden);
  end if;
end $$;

create function public.roll_free(p_campaign uuid, p_expr text, p_hidden boolean default false,
  p_char uuid default null) returns void
language plpgsql volatile security definer set search_path='' as $$
declare d record; c public.characters; e text := lower(replace(coalesce(p_expr,''),' ','')); begin
  if coalesce(public.role_in(p_campaign),'espectador')='espectador' then raise exception 'Sem permissão para rolar'; end if;
  if p_char is not null then
    c := public._char_for_roll(p_char);
    if c.campaign_id<>p_campaign then raise exception 'Personagem de outra campanha'; end if;
  end if;
  select * into d from public._roll_expr(p_expr);
  perform public._log_roll(p_campaign,c.id,c.data->>'color',coalesce(c.name||': ','')||e,
    d.dice,d.bonus,d.total,null, e ~ '^1?d20([+-]\d+)?$' and d.dice[1]=20,'',p_hidden);
end $$;

create function public.roll_enemy(p_campaign uuid, p_label text, p_expr text, p_hidden boolean default true,
  p_detail text default '') returns void
language plpgsql volatile security definer set search_path='' as $$
declare d record; begin
  if coalesce(public.role_in(p_campaign),'') not in('proprietario','mestre') then raise exception 'Só o mestre'; end if;
  select * into d from public._roll_expr(p_expr);
  perform public._log_roll(p_campaign,null,'#d9534f',p_label,d.dice,d.bonus,d.total,null,false,left(p_detail,60),p_hidden);
end $$;

create function public.roll_enemy_test(p_campaign uuid, p_label text, p_dados int, p_bonus int,
  p_hidden boolean default true) returns void
language plpgsql volatile security definer set search_path='' as $$
declare t record; begin
  if coalesce(public.role_in(p_campaign),'') not in('proprietario','mestre') then raise exception 'Só o mestre'; end if;
  select * into t from public._roll_test(coalesce(p_dados,1), coalesce(p_bonus,0));
  perform public._log_roll(p_campaign,null,'#d9534f',p_label,t.dice,coalesce(p_bonus,0),t.total,t.keep,t.kept=20,'',p_hidden);
end $$;

create function public.roll_init(p_qt int) returns int
language sql volatile set search_path='' as $$ select kept from public._roll_test(p_qt,0) $$;

revoke execute on function public._int(text,int), public._roll_expr(text,int), public._roll_test(int,int),
  public._attr_of(text), public._skill_bonus(jsonb,text), public._char_for_roll(uuid),
  public._log_roll(uuid,uuid,text,text,int[],int,int,text,boolean,text,boolean) from public, anon, authenticated;
revoke execute on function public.roll_skill(uuid,text,boolean,int,int), public.roll_action(uuid,int,boolean,int,int),
  public.roll_free(uuid,text,boolean,uuid), public.roll_enemy(uuid,text,text,boolean,text),
  public.roll_enemy_test(uuid,text,int,int,boolean), public.roll_init(int) from public, anon;
grant execute on function public.roll_skill(uuid,text,boolean,int,int), public.roll_action(uuid,int,boolean,int,int),
  public.roll_free(uuid,text,boolean,uuid), public.roll_enemy(uuid,text,text,boolean,text),
  public.roll_enemy_test(uuid,text,int,int,boolean), public.roll_init(int) to authenticated;
-- roll_init chama _roll_test como o próprio usuário:
grant execute on function public._roll_test(int,int) to authenticated;

notify pgrst, 'reload schema';

-- ---------- tempo real (som de crítico para todos) ----------
do $$ begin
  if exists(select 1 from pg_publication where pubname='supabase_realtime')
     and not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and tablename='dice_rolls') then
    alter publication supabase_realtime add table public.dice_rolls;
  end if;
end $$;
