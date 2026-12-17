-- Impulse Finance — schéma initial
-- Multi-cabinets : chaque cabinet (Impulse Finance, puis les confrères invités) est une organisation
-- étanche. Un utilisateur ne voit que les organisations dont il est membre (RLS).

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  created_at timestamptz not null default now()
);

-- Administrateurs de la plateforme (Impulse Finance) : peuvent créer des cabinets confrères.
create table public.platform_admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);

create type public.member_role as enum ('admin', 'collaborateur', 'lecture');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  full_name text
);

create table public.memberships (
  org_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role public.member_role not null default 'collaborateur',
  created_at timestamptz not null default now(),
  primary key (org_id, user_id)
);

create table public.dossiers (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  name text not null,
  siren text,
  pennylane_enabled boolean not null default false,
  created_at timestamptz not null default now()
);

-- Jeton API Pennylane du dossier : jamais renvoyé au navigateur (lu uniquement côté serveur).
create table public.dossier_secrets (
  dossier_id uuid primary key references public.dossiers(id) on delete cascade,
  pennylane_token text not null,
  updated_at timestamptz not null default now()
);

create type public.project_type as enum ('previsionnel', 'valorisation', 'reporting');

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  dossier_id uuid not null references public.dossiers(id) on delete cascade,
  type public.project_type not null,
  name text not null,
  data jsonb not null default '{}'::jsonb,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index on public.dossiers (org_id);
create index on public.projects (org_id);
create index on public.projects (dossier_id);

-- ---------------------------------------------------------------------------
-- Fonctions d'aide (security definer pour éviter la récursion RLS)
-- ---------------------------------------------------------------------------

create or replace function public.is_member(o uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from memberships where org_id = o and user_id = auth.uid());
$$;

create or replace function public.can_edit(o uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from memberships
    where org_id = o and user_id = auth.uid() and role in ('admin', 'collaborateur')
  );
$$;

create or replace function public.is_org_admin(o uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from memberships where org_id = o and user_id = auth.uid() and role = 'admin'
  );
$$;

create or replace function public.is_platform_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from platform_admins where user_id = auth.uid());
$$;

-- Profil créé automatiquement à l'inscription / l'invitation
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, email, full_name)
  values (new.id, new.email, coalesce(new.raw_user_meta_data->>'full_name', null))
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger projects_touch before update on public.projects
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------

alter table public.organizations enable row level security;
alter table public.platform_admins enable row level security;
alter table public.memberships enable row level security;
alter table public.profiles enable row level security;
alter table public.dossiers enable row level security;
alter table public.dossier_secrets enable row level security;
alter table public.projects enable row level security;

-- Organisations : visibles par leurs membres ; création/renommage réservés aux admins.
create policy org_select on public.organizations for select
  using (public.is_member(id) or public.is_platform_admin());
create policy org_update on public.organizations for update
  using (public.is_org_admin(id)) with check (public.is_org_admin(id));

-- Admins plateforme : chacun voit seulement sa propre ligne.
create policy pa_select on public.platform_admins for select using (user_id = auth.uid());

-- Membres : visibles au sein du cabinet ; gérés par les admins du cabinet.
create policy mem_select on public.memberships for select using (public.is_member(org_id));
create policy mem_admin_write on public.memberships for all
  using (public.is_org_admin(org_id)) with check (public.is_org_admin(org_id));

-- Profils : soi-même et les membres de ses cabinets.
create policy prof_select on public.profiles for select using (
  id = auth.uid() or exists (
    select 1 from public.memberships m1
    join public.memberships m2 on m1.org_id = m2.org_id
    where m1.user_id = auth.uid() and m2.user_id = profiles.id
  )
);
create policy prof_update on public.profiles for update using (id = auth.uid());

-- Dossiers
create policy dos_select on public.dossiers for select using (public.is_member(org_id));
create policy dos_insert on public.dossiers for insert with check (public.can_edit(org_id));
create policy dos_update on public.dossiers for update
  using (public.can_edit(org_id)) with check (public.can_edit(org_id));
create policy dos_delete on public.dossiers for delete using (public.is_org_admin(org_id));

-- Secrets : aucune politique de lecture → inaccessibles depuis le navigateur.
-- Écriture par les collaborateurs du cabinet ; lecture uniquement via la clé service côté serveur.
create policy sec_insert on public.dossier_secrets for insert with check (
  exists (select 1 from public.dossiers d where d.id = dossier_id and public.can_edit(d.org_id))
);
create policy sec_update on public.dossier_secrets for update using (
  exists (select 1 from public.dossiers d where d.id = dossier_id and public.can_edit(d.org_id))
);

-- Projets
create policy prj_select on public.projects for select using (public.is_member(org_id));
create policy prj_insert on public.projects for insert with check (
  public.can_edit(org_id)
  and exists (select 1 from public.dossiers d where d.id = dossier_id and d.org_id = projects.org_id)
);
create policy prj_update on public.projects for update
  using (public.can_edit(org_id)) with check (public.can_edit(org_id));
create policy prj_delete on public.projects for delete using (public.can_edit(org_id));

-- ---------------------------------------------------------------------------
-- Amorçage : après avoir créé votre compte, exécuter (en remplaçant l'e-mail) :
--
--   insert into public.organizations (name) values ('IMPULSE FINANCE');
--   insert into public.platform_admins (user_id)
--     select id from auth.users where email = 'vous@impulse-finance.fr';
--   insert into public.memberships (org_id, user_id, role)
--     select o.id, u.id, 'admin' from public.organizations o, auth.users u
--     where o.name = 'IMPULSE FINANCE' and u.email = 'vous@impulse-finance.fr';
-- ---------------------------------------------------------------------------
