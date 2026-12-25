# D’Martínez Esmeraldas

Tienda adaptable a celular y computador, conectada al proyecto Supabase existente para catálogo, inventario, autenticación del administrador y almacenamiento de fotos. La página Retro Sync se conserva en `/retro-sync`.

## Ejecutar en local

1. Instala Node.js 20.19 o superior.
2. Crea un archivo `.env` en la raíz, tomando `.env.example` como referencia:

   ```env
   VITE_SUPABASE_URL=https://tu-proyecto.supabase.co
   VITE_SUPABASE_PUBLISHABLE_KEY=tu-clave-publishable
   ```

3. En PowerShell, desde la carpeta del proyecto:

   ```powershell
   npm install
   npm run dev
   ```

4. Abre la dirección local de Vite. La tienda está en `/`, el panel en `/admin` y Retro Sync en `/retro-sync`.

`.env` no se debe subir a Git. La clave publishable está diseñada para estar en el navegador; nunca uses la clave `service_role` en el frontend.

## Configurar Supabase

La migración de joyería está en [`supabase/jewelry_schema.sql`](supabase/jewelry_schema.sql). Ejecútala en **SQL Editor** del proyecto Supabase antes de abrir la tienda. Conserva los productos y categorías existentes, agrega detalles de joyería y fotos, y crea el control de acceso para el administrador. Configura RLS para que el público solo lea productos y categorías activos y únicamente el administrador pueda modificarlos.

> La migración reemplaza las políticas RLS existentes en `public.products` y `public.categories`. No borra las filas de productos ni categorías.

1. En **Authentication → Settings**, desactiva el registro público.
2. En **Authentication → Users**, crea el usuario administrador con correo y contraseña.
3. Cambia el correo en el siguiente bloque y ejecútalo en **SQL Editor**. Si el correo aún no está registrado, el bloque falla sin otorgar acceso:

   ```sql
   do $$
   declare
     v_admin_id uuid;
   begin
     select id into v_admin_id
     from auth.users
     where lower(email) = lower('admin@tudominio.com')
     order by created_at desc
     limit 1;

     if v_admin_id is null then
       raise exception 'No existe ese usuario en Authentication → Users.';
     end if;

     insert into public.jewelry_store_admins (user_id)
     values (v_admin_id)
     on conflict (user_id) do nothing;
   end;
   $$;
   ```

4. Configura las URL permitidas en **Authentication → URL Configuration** para desarrollo y para el dominio publicado.
5. Entra por **Acceso administrador**. En **Datos de la tienda**, define el WhatsApp en formato internacional (solo dígitos), contacto y texto de portada. **Apariencia de la tienda** permite elegir modo claro u oscuro y cambia la variante del logo.

Para cambiar el tema desde SQL Editor, ejecuta este bloque con `"dark"` o `"light"`:

```sql
update public.jewelry_store_settings
set value = jsonb_set(value, '{theme}', '"dark"'::jsonb, true)
where key = 'storefront';
```

La migración mantiene el catálogo que ya existe en Supabase, añade las categorías que falten y copia las imágenes principales actuales a la galería. Desde el panel se pueden subir hasta ocho fotos JPG, PNG o WebP por producto; se optimizan en el navegador y se almacenan en Supabase Storage.

## Publicar en Vercel

El `vercel.json` de la raíz compila este proyecto con `npm run build` y publica `dist`. En **Project Settings → Environment Variables**, agrega `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY`; no subas `.env`. Tras publicar, verifica `/`, `/admin` y `/retro-sync`.

## Usar el panel

- **Agregar producto:** nombre, referencia, categoría, descripción, material, quilates, talla, precio y unidades.
- **Fotos:** selecciona varias; cambia el orden con las flechas, elige la principal o quita fotos.
- **De tu interés:** activa la casilla para destacar la pieza.
- **Registrar venta:** escribe una cantidad entera. Supabase valida el inventario y no permite cantidades negativas.
- **Ocultar / mostrar:** conserva el producto en el inventario sin publicarlo u ofrece volver a mostrarlo.
- **Eliminar:** pide confirmación antes de borrar el producto y sus referencias de fotos.
- **Datos de la tienda:** edita portada, WhatsApp, contacto y tema.
- **Cerrar sesión:** invalida la sesión de administración.

Los productos sin unidades muestran «Agotado» y no permiten iniciar una compra. Los cambios del catálogo se comparten mediante Supabase.

## Retro Sync

Se conserva la página original, ahora disponible en `/retro-sync`. Su estado se guarda en el almacenamiento local del navegador. No forma parte del catálogo ni usa las tablas de joyería.
