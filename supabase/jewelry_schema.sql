create extension if not exists pgcrypto;

create table if not exists public.jewelry_store_admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

create or replace function public.jewelry_is_store_admin()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.jewelry_store_admins
    where user_id = (select auth.uid())
  );
$$;

revoke all on function public.jewelry_is_store_admin() from public, anon;
grant execute on function public.jewelry_is_store_admin() to anon, authenticated;

insert into public.categories (name, slug, description, sort_order, is_active)
select missing.name, missing.slug, missing.description, missing.sort_order, true
from (values
  ('Dijes', 'dijes', 'Dijes y colgantes con esmeraldas colombianas.', 5),
  ('Accesorios', 'accesorios', 'Accesorios para guardar y lucir tus joyas.', 6)
) as missing(name, slug, description, sort_order)
where not exists (
  select 1 from public.categories
  where categories.slug = missing.slug
);

alter table public.products
  add column if not exists material text not null default '',
  add column if not exists gemstone_weight numeric(8, 2),
  add column if not exists size text not null default '';

create table if not exists public.product_images (
  id uuid primary key default gen_random_uuid(),
  product_id integer not null references public.products (id) on delete cascade,
  image_url text not null,
  storage_path text,
  display_order integer not null default 0 check (display_order >= 0),
  is_primary boolean not null default false
);

create index if not exists product_images_product_order_idx
  on public.product_images (product_id, display_order);

insert into public.product_images (product_id, image_url, display_order, is_primary)
select products.id, products.image_url, 0, true
from public.products
where products.image_url is not null
  and btrim(products.image_url) <> ''
  and not exists (
    select 1
    from public.product_images
    where product_images.product_id = products.id
  );

create table if not exists public.jewelry_store_settings (
  key text primary key,
  value jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

insert into public.jewelry_store_settings (key, value)
values (
  'storefront',
  '{
    "hero_title": "Una joya única,\ncomo tu historia.",
    "hero_description": "Esmeraldas colombianas y diseño atemporal. Piezas especiales para celebrar eso que te hace irrepetible.",
    "theme": "light",
    "whatsapp": "",
    "phone": "",
    "email": "",
    "instagram": "",
    "facebook": ""
  }'::jsonb
)
on conflict (key) do nothing;

create or replace function public.jewelry_update_updated_at()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists jewelry_store_settings_updated_at on public.jewelry_store_settings;
create trigger jewelry_store_settings_updated_at
before update on public.jewelry_store_settings
for each row execute function public.jewelry_update_updated_at();

create or replace function public.jewelry_record_sale(p_product_id integer, p_quantity integer)
returns integer
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  remaining integer;
begin
  if not public.jewelry_is_store_admin() then
    raise exception 'Solo el administrador puede registrar ventas.' using errcode = '42501';
  end if;

  if p_quantity is null or p_quantity < 1 then
    raise exception 'La cantidad debe ser un entero mayor que cero.' using errcode = '22023';
  end if;

  update public.products
  set stock = stock - p_quantity
  where id = p_product_id and stock >= p_quantity
  returning stock into remaining;

  if not found then
    raise exception 'El producto no existe o no hay suficientes unidades disponibles.' using errcode = '22023';
  end if;

  return remaining;
end;
$$;

revoke all on function public.jewelry_record_sale(integer, integer) from public, anon;
grant execute on function public.jewelry_record_sale(integer, integer) to authenticated;

alter table public.jewelry_store_admins enable row level security;
alter table public.products enable row level security;
alter table public.categories enable row level security;
alter table public.product_images enable row level security;
alter table public.jewelry_store_settings enable row level security;

do $$
declare
  existing_policy record;
begin
  for existing_policy in
    select policyname, tablename
    from pg_policies
    where schemaname = 'public'
      and tablename in ('products', 'categories')
  loop
    execute format('drop policy %I on public.%I', existing_policy.policyname, existing_policy.tablename);
  end loop;
end;
$$;

create policy "Public can view active jewelry products"
on public.products for select
to anon, authenticated
using (is_active or public.jewelry_is_store_admin());

create policy "Store admins can manage jewelry products"
on public.products for all
to authenticated
using (public.jewelry_is_store_admin())
with check (public.jewelry_is_store_admin());

create policy "Public can view active jewelry categories"
on public.categories for select
to anon, authenticated
using (is_active or public.jewelry_is_store_admin());

create policy "Store admins can manage jewelry categories"
on public.categories for all
to authenticated
using (public.jewelry_is_store_admin())
with check (public.jewelry_is_store_admin());

drop policy if exists "Public can view active jewelry images" on public.product_images;
create policy "Public can view active jewelry images"
on public.product_images for select
to anon, authenticated
using (
  exists (
    select 1 from public.products
    where products.id = product_images.product_id
      and (products.is_active or public.jewelry_is_store_admin())
  )
);

drop policy if exists "Store admins can manage jewelry images" on public.product_images;
create policy "Store admins can manage jewelry images"
on public.product_images for all
to authenticated
using (public.jewelry_is_store_admin())
with check (public.jewelry_is_store_admin());

drop policy if exists "Public can read jewelry storefront settings" on public.jewelry_store_settings;
create policy "Public can read jewelry storefront settings"
on public.jewelry_store_settings for select
to anon, authenticated
using (key = 'storefront');

drop policy if exists "Store admins can update jewelry storefront settings" on public.jewelry_store_settings;
create policy "Store admins can update jewelry storefront settings"
on public.jewelry_store_settings for all
to authenticated
using (public.jewelry_is_store_admin())
with check (public.jewelry_is_store_admin());

revoke all on public.jewelry_store_admins from public, anon, authenticated;
revoke insert, update, delete on public.products, public.categories from public, anon;
grant select on public.products, public.categories, public.product_images, public.jewelry_store_settings to anon, authenticated;
grant insert, update, delete on public.products, public.categories, public.product_images, public.jewelry_store_settings to authenticated;

do $$
declare
  products_id_sequence text := pg_get_serial_sequence('public.products', 'id');
begin
  if products_id_sequence is not null then
    execute format('grant usage, select on sequence %s to authenticated', products_id_sequence);
  end if;
end;
$$;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('jewelry-product-images', 'jewelry-product-images', true, 8388608, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Public can view jewelry product photos" on storage.objects;
create policy "Public can view jewelry product photos"
on storage.objects for select
to anon, authenticated
using (bucket_id = 'jewelry-product-images');

drop policy if exists "Store admins can upload jewelry product photos" on storage.objects;
create policy "Store admins can upload jewelry product photos"
on storage.objects for insert
to authenticated
with check (bucket_id = 'jewelry-product-images' and public.jewelry_is_store_admin());

drop policy if exists "Store admins can update jewelry product photos" on storage.objects;
create policy "Store admins can update jewelry product photos"
on storage.objects for update
to authenticated
using (bucket_id = 'jewelry-product-images' and public.jewelry_is_store_admin())
with check (bucket_id = 'jewelry-product-images' and public.jewelry_is_store_admin());

drop policy if exists "Store admins can delete jewelry product photos" on storage.objects;
create policy "Store admins can delete jewelry product photos"
on storage.objects for delete
to authenticated
using (bucket_id = 'jewelry-product-images' and public.jewelry_is_store_admin());
