/** Schéma appliqué automatiquement au premier accès. Idempotent. */
export const SCHEMA = `
create table if not exists c360_recettes (id text primary key, donnees jsonb, statut text not null default 'publiee' check (statut in ('publiee','a_verifier','supprimee')), origine text not null default 'ia', maj timestamptz not null default now(), cree timestamptz not null default now());
create index if not exists c360_recettes_maj on c360_recettes (maj);
create table if not exists c360_photos (id uuid primary key default gen_random_uuid(), type text not null, contenu bytea not null, auteur text, licence text, source text, cree timestamptz not null default now());
create table if not exists c360_docs (foyer text not null, id text not null, type text not null, donnees jsonb, maj bigint not null, supprime boolean not null default false, rev bigint not null, primary key (foyer, id));
create index if not exists c360_docs_rev on c360_docs (foyer, rev);
create sequence if not exists c360_rev;
create table if not exists c360_config (cle text primary key, valeur jsonb not null);
create table if not exists c360_journal (id bigserial primary key, quand timestamptz not null default now(), type text not null, ok boolean not null, detail jsonb);
create table if not exists c360_tentatives (ip text not null, quand timestamptz not null default now());
create table if not exists c360_sauvegardes (id bigserial primary key, quand timestamptz not null default now(), contenu jsonb not null);
alter table c360_recettes enable row level security;
alter table c360_photos enable row level security;
alter table c360_docs enable row level security;
alter table c360_config enable row level security;
alter table c360_journal enable row level security;
alter table c360_tentatives enable row level security;
alter table c360_sauvegardes enable row level security;
`;
