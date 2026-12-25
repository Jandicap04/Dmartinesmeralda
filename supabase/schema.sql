create extension if not exists pgcrypto;

create table if not exists public.store_admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

create or replace function public.is_store_admin()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.store_admins
    where user_id = (select auth.uid())
  );
$$;

revoke all on function public.is_store_admin() from public, anon;
grant execute on function public.is_store_admin() to anon, authenticated;

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 100),
  reference text not null unique check (char_length(reference) between 1 and 32),
  category text not null check (category in ('anillos', 'collares', 'aretes', 'pulseras', 'dijes', 'accesorios')),
  description text not null default '',
  material text not null default '',
  gemstone_weight numeric(8, 2) check (gemstone_weight is null or gemstone_weight >= 0),
  size text not null default '',
  price numeric(12, 0) not null check (price >= 0),
  stock integer not null default 0 check (stock >= 0),
  featured boolean not null default false,
  visible boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.product_images (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  image_url text not null,
  storage_path text,
  display_order integer not null default 0 check (display_order >= 0),
  is_primary boolean not null default false
);

create table if not exists public.store_settings (
  key text primary key,
  value jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

insert into public.store_settings (key, value)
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

create or replace function public.update_updated_at()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists products_updated_at on public.products;
create trigger products_updated_at
before update on public.products
for each row execute function public.update_updated_at();

drop trigger if exists store_settings_updated_at on public.store_settings;
create trigger store_settings_updated_at
before update on public.store_settings
for each row execute function public.update_updated_at();

create or replace function public.record_sale(p_product_id uuid, p_quantity integer)
returns integer
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  remaining integer;
begin
  if not public.is_store_admin() then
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

revoke all on function public.record_sale(uuid, integer) from public, anon;
grant execute on function public.record_sale(uuid, integer) to authenticated;

alter table public.store_admins enable row level security;
alter table public.products enable row level security;
alter table public.product_images enable row level security;
alter table public.store_settings enable row level security;

drop policy if exists "Public can view visible products" on public.products;
create policy "Public can view visible products"
on public.products for select
to anon, authenticated
using (visible or public.is_store_admin());

drop policy if exists "Admins can manage products" on public.products;
create policy "Admins can manage products"
on public.products for all
to authenticated
using (public.is_store_admin())
with check (public.is_store_admin());

drop policy if exists "Public can view images for visible products" on public.product_images;
create policy "Public can view images for visible products"
on public.product_images for select
to anon, authenticated
using (
  exists (
    select 1 from public.products
    where products.id = product_images.product_id
      and (products.visible or public.is_store_admin())
  )
);

drop policy if exists "Admins can manage product images" on public.product_images;
create policy "Admins can manage product images"
on public.product_images for all
to authenticated
using (public.is_store_admin())
with check (public.is_store_admin());

drop policy if exists "Public can read storefront settings" on public.store_settings;
create policy "Public can read storefront settings"
on public.store_settings for select
to anon, authenticated
using (key = 'storefront');

drop policy if exists "Admins can update storefront settings" on public.store_settings;
create policy "Admins can update storefront settings"
on public.store_settings for all
to authenticated
using (public.is_store_admin())
with check (public.is_store_admin());

revoke all on public.store_admins from anon, authenticated;
grant select on public.products, public.product_images, public.store_settings to anon, authenticated;
grant insert, update, delete on public.products, public.product_images, public.store_settings to authenticated;

insert into public.products (name, reference, category, description, material, gemstone_weight, size, price, stock, featured)
values
  ('Anillo Luz de Muzo', 'DM-001', 'anillos', 'Una esmeralda de verde profundo enmarcada por un diseño delicado que atrapa la luz a cada movimiento.', 'Oro amarillo de 18k', 0.75, 'Talla 7', 1850000, 3, true),
  ('Collar Jardín Secreto', 'DM-002', 'collares', 'Un punto de color y elegancia para llevar cerca del corazón. Su cadena fina acompaña la piedra con sutileza.', 'Plata ley 925 bañada en oro', 0.42, '', 920000, 4, true),
  ('Aretes Destello Andino', 'DM-003', 'aretes', 'Un par de esmeraldas luminosas con silueta clásica y cierre cómodo para celebrar cualquier ocasión.', 'Oro amarillo de 18k', 0.60, '', 1460000, 2, true),
  ('Pulsera Río Verde', 'DM-004', 'pulseras', 'Diseño delicado inspirado en los verdes paisajes colombianos, pensado para combinar y atesorar.', 'Plata ley 925', 0.30, 'Ajustable', 680000, 5, false),
  ('Dije Hoja Esmeralda', 'DM-005', 'dijes', 'Un pequeño homenaje a la naturaleza, terminado a mano y listo para acompañar tu cadena favorita.', 'Oro amarillo de 18k', 0.25, '', 740000, 0, false),
  ('Estuche Guardajoyas', 'DM-006', 'accesorios', 'Un estuche suave y práctico para cuidar tus piezas favoritas en casa o llevarlas contigo.', 'Exterior textil y forro aterciopelado', null, '', 165000, 7, false)
on conflict (reference) do nothing;

insert into public.product_images (product_id, image_url, display_order, is_primary)
select products.id, samples.image_url, 0, true
from (values
  ('DM-001', 'https://images.unsplash.com/photo-1605100804763-247f67b3557e?auto=format&fit=crop&w=900&q=82'),
  ('DM-002', 'https://images.unsplash.com/photo-1599643478518-a784e5dc4c8f?auto=format&fit=crop&w=900&q=82'),
  ('DM-003', 'https://images.unsplash.com/photo-1535632066927-ab7c9ab60908?auto=format&fit=crop&w=900&q=82'),
  ('DM-004', 'https://images.unsplash.com/photo-1611652022419-a9419f74343d?auto=format&fit=crop&w=900&q=82'),
  ('DM-005', 'https://images.unsplash.com/photo-1617038220319-276d3cfab638?auto=format&fit=crop&w=900&q=82'),
  ('DM-006', 'https://images.unsplash.com/photo-1515562141207-7a88fb7ce338?auto=format&fit=crop&w=900&q=82')
) as samples(reference, image_url)
join public.products on products.reference = samples.reference
where not exists (
  select 1 from public.product_images
  where product_images.product_id = products.id and product_images.is_primary
);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('product-images', 'product-images', true, 8388608, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Public can view product photos" on storage.objects;
create policy "Public can view product photos"
on storage.objects for select
to anon, authenticated
using (bucket_id = 'product-images');

drop policy if exists "Admins can upload product photos" on storage.objects;
create policy "Admins can upload product photos"
on storage.objects for insert
to authenticated
with check (bucket_id = 'product-images' and public.is_store_admin());

drop policy if exists "Admins can update product photos" on storage.objects;
create policy "Admins can update product photos"
on storage.objects for update
to authenticated
using (bucket_id = 'product-images' and public.is_store_admin())
with check (bucket_id = 'product-images' and public.is_store_admin());

drop policy if exists "Admins can delete product photos" on storage.objects;
create policy "Admins can delete product photos"
on storage.objects for delete
to authenticated
using (bucket_id = 'product-images' and public.is_store_admin());
