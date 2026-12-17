-- Charte graphique et mentions du cabinet, utilisées dans les rapports PDF.
-- { logo, color, signatoryName, signatoryTitle, address, city, footer, closingText }
alter table public.organizations
  add column if not exists branding jsonb not null default '{}'::jsonb;
