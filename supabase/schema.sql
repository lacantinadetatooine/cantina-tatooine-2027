-- ============================================================================
-- La Cantina de Tatooine · Datapad 2027 — Esquema Supabase
-- ============================================================================
-- Pega y ejecuta este script completo en: Supabase Dashboard → SQL Editor → Run
-- Permite sincronización privada por cuenta, subida de portadas y traspaso fácil.

-- 1. Tabla principal de registros (cómics, libros, pelis, compras, contenido)
create table if not exists public.cantina_items (
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  type text not null check (type in ('comic', 'book', 'movie', 'purchase', 'content')),
  title text not null,
  data jsonb not null default '{}'::jsonb,
  deleted boolean not null default false,
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create index if not exists cantina_items_user_updated_idx
  on public.cantina_items (user_id, updated_at desc);

create index if not exists cantina_items_user_type_idx
  on public.cantina_items (user_id, type);

alter table public.cantina_items enable row level security;

drop policy if exists "cantina_items_select_own" on public.cantina_items;
create policy "cantina_items_select_own"
  on public.cantina_items for select
  using (auth.uid() = user_id);

drop policy if exists "cantina_items_insert_own" on public.cantina_items;
create policy "cantina_items_insert_own"
  on public.cantina_items for insert
  with check (auth.uid() = user_id);

drop policy if exists "cantina_items_update_own" on public.cantina_items;
create policy "cantina_items_update_own"
  on public.cantina_items for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "cantina_items_delete_own" on public.cantina_items;
create policy "cantina_items_delete_own"
  on public.cantina_items for delete
  using (auth.uid() = user_id);

-- 2. Tabla de ideas de invitados (Café con Droides — Fase 2)
create table if not exists public.cantina_guests (
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  data jsonb not null default '{}'::jsonb,
  deleted boolean not null default false,
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create index if not exists cantina_guests_user_updated_idx
  on public.cantina_guests (user_id, updated_at desc);

alter table public.cantina_guests enable row level security;

drop policy if exists "cantina_guests_select_own" on public.cantina_guests;
create policy "cantina_guests_select_own"
  on public.cantina_guests for select
  using (auth.uid() = user_id);

drop policy if exists "cantina_guests_insert_own" on public.cantina_guests;
create policy "cantina_guests_insert_own"
  on public.cantina_guests for insert
  with check (auth.uid() = user_id);

drop policy if exists "cantina_guests_update_own" on public.cantina_guests;
create policy "cantina_guests_update_own"
  on public.cantina_guests for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "cantina_guests_delete_own" on public.cantina_guests;
create policy "cantina_guests_delete_own"
  on public.cantina_guests for delete
  using (auth.uid() = user_id);

-- 3. Bucket de Storage para portadas subidas desde móvil o PC
insert into storage.buckets (id, name, public)
values ('cantina-covers', 'cantina-covers', true)
on conflict (id) do nothing;

drop policy if exists "cantina_covers_public_read" on storage.objects;
create policy "cantina_covers_public_read"
  on storage.objects for select
  using (bucket_id = 'cantina-covers');

drop policy if exists "cantina_covers_insert_own" on storage.objects;
create policy "cantina_covers_insert_own"
  on storage.objects for insert
  with check (
    bucket_id = 'cantina-covers'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

drop policy if exists "cantina_covers_update_own" on storage.objects;
create policy "cantina_covers_update_own"
  on storage.objects for update
  using (
    bucket_id = 'cantina-covers'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

drop policy if exists "cantina_covers_delete_own" on storage.objects;
create policy "cantina_covers_delete_own"
  on storage.objects for delete
  using (
    bucket_id = 'cantina-covers'
    and auth.uid()::text = (storage.foldername(name))[1]
  );
