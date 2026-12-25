# D’Martínez Esmeraldas

Tienda estática optimizada para móvil, conectada a Supabase para catálogo, inventario, autenticación del administrador y almacenamiento de fotos.

## Vista local

1. Instala Python 3 si todavía no está instalado.
2. Abre PowerShell en la carpeta de este proyecto.
3. Ejecuta `python app.py`.
4. Visita `http://127.0.0.1:8000`. El panel está en `http://127.0.0.1:8000/admin`.

El servidor incluido es solo para desarrollo. La base de datos, el acceso y las imágenes se administran en Supabase.

## Crear el proyecto de Supabase

1. Crea un proyecto en [supabase.com](https://supabase.com/).
2. En **SQL Editor**, crea una consulta, pega el contenido de `supabase/schema.sql` y ejecútala. Esto crea las tablas, las políticas de seguridad, un depósito público de solo lectura con escrituras restringidas al administrador y seis productos de muestra.
3. En **Project Settings → API**, copia la **Project URL** y la clave pública **anon / publishable**. En `static/js/supabase-config.js`, asígnalas a `supabaseUrl` y `supabaseAnonKey`.
   - La clave `anon`/publishable es pública y está diseñada para estar en el navegador; las políticas RLS restringen los cambios a administradores.
   - Nunca pongas la clave `service_role`, contraseñas ni secretos en este archivo.
4. En **Authentication → Settings**, desactiva el registro público de usuarios.
5. En **Authentication → Users**, crea el usuario de administración con su correo y contraseña. No hay formulario de registro en la tienda.
6. Copia el UUID de ese usuario y, en **SQL Editor**, autoriza únicamente esa cuenta:

   ```sql
   insert into public.store_admins (user_id)
   values ('PEGA-AQUI-EL-UUID-DEL-USUARIO');
   ```

7. Guarda la configuración, recarga la página y entra por **Acceso administrador**. En **Datos de la tienda**, registra el WhatsApp en formato internacional (solo números), los datos de contacto y el texto de portada. Desde **Apariencia de la tienda** puedes escoger el tema claro u oscuro; se usa automáticamente la variante de logo correspondiente.

Las imágenes de muestra son externas. Sin conexión a Supabase, la portada muestra seis productos de demostración claramente identificados. Desde el panel puedes subir fotos JPG, PNG o WebP; se redimensionan y comprimen en el navegador, se guardan en Supabase y se pueden reordenar o elegir como foto principal.

## Publicar

1. Configura y prueba primero Supabase con las instrucciones anteriores.
2. Publica `index.html`, `admin.html` y la carpeta `static/` en un alojamiento de sitios estáticos, como Netlify o Vercel. No subas un archivo `.env` ni claves privadas.
3. Abre el dominio HTTPS que te asigne el proveedor, comprueba el catálogo y prueba `/admin`.
4. En Supabase, configura las URL permitidas de **Authentication → URL Configuration** con el dominio publicado.
5. Mantén esta tienda en su repositorio dedicado. No publiques el repositorio padre `C:\Users\tatia`: abarca archivos personales fuera del proyecto. Configura el remoto de Git únicamente en la carpeta de esta tienda.

El dominio personalizado, el proyecto de Supabase y las cuentas de alojamiento se configuran con las cuentas de su propietario; no están incluidos en el código.

## Usar el panel

- **Agregar producto:** nombre, referencia, categoría, descripción, material, peso en quilates, talla, precio y unidades.
- **Fotos:** selecciona varias; usa las flechas para ordenarlas, «Elegir principal» para escoger la portada y «Quitar» para retirar una foto. Se permiten hasta ocho imágenes por producto.
- **De tu interés:** activa esa casilla para que la pieza aparezca entre las destacadas.
- **Registrar venta:** indica una cantidad entera. Supabase valida la disponibilidad y no deja que el inventario quede negativo.
- **Ocultar / mostrar:** conserva el producto en el panel sin publicarlo u ofrece volver a publicarlo.
- **Eliminar:** pide confirmación antes de borrar el producto y sus referencias de fotos.
- **Datos de la tienda:** cambia la frase de portada, el WhatsApp y los datos de contacto.
- **Cerrar sesión:** invalida la sesión de administración en Supabase.

Los productos agotados siguen apareciendo en la tienda con la etiqueta «Agotado» y sin opción de compra. Los datos de inventario se comparten en tiempo real mediante la base de datos en la nube.
