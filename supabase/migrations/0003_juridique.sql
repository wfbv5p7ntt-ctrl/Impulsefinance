-- Brique « Outils juridiques »

-- Dossier permanent juridique de la société (identité, capital, associés, dirigeants, CAC, bénéficiaires effectifs)
alter table public.dossiers add column if not exists legal jsonb not null default '{}'::jsonb;

create type public.formality_status as enum ('brouillon', 'formulaire', 'documents', 'signature', 'signe', 'depot', 'cloture');

create table public.formalities (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  dossier_id uuid not null references public.dossiers(id) on delete cascade,
  title text not null,
  status public.formality_status not null default 'formulaire',
  decision_date date,
  signature_date date,
  data jsonb not null default '{}'::jsonb,
  yousign_request_id text,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.formalities (org_id);
create index on public.formalities (dossier_id);
create index on public.formalities (yousign_request_id);
create trigger formalities_touch before update on public.formalities
  for each row execute function public.touch_updated_at();

alter table public.formalities enable row level security;
create policy fml_select on public.formalities for select using (public.is_member(org_id));
create policy fml_insert on public.formalities for insert with check (
  public.can_edit(org_id)
  and exists (select 1 from public.dossiers d where d.id = dossier_id and d.org_id = formalities.org_id)
);
create policy fml_update on public.formalities for update
  using (public.can_edit(org_id)) with check (public.can_edit(org_id));
create policy fml_delete on public.formalities for delete using (public.can_edit(org_id));

-- Identifiants des services externes, par cabinet. Aucune lecture depuis le navigateur :
-- seules les routes serveur les lisent avec la clé service.
create table public.org_secrets (
  org_id uuid primary key references public.organizations(id) on delete cascade,
  yousign_api_key text,
  yousign_env text not null default 'sandbox',
  yousign_webhook_secret text,
  inpi_login text,
  inpi_password text,
  inpi_env text not null default 'demo',
  updated_at timestamptz not null default now()
);
alter table public.org_secrets enable row level security;
create policy sec_org_insert on public.org_secrets for insert with check (public.is_org_admin(org_id));
create policy sec_org_update on public.org_secrets for update using (public.is_org_admin(org_id)) with check (public.is_org_admin(org_id));

-- Indique au navigateur quelles intégrations sont configurées, sans exposer les secrets
create or replace function public.org_integrations(o uuid)
returns table (yousign boolean, yousign_env text, inpi boolean, inpi_env text)
language sql stable security definer set search_path = public as $$
  select s.yousign_api_key is not null, s.yousign_env, s.inpi_login is not null, s.inpi_env
  from org_secrets s where s.org_id = o and public.is_member(o);
$$;

-- Actes signés (Yousign) : stockage privé, accessible uniquement par les routes serveur
insert into storage.buckets (id, name, public) values ('actes', 'actes', false) on conflict (id) do nothing;
