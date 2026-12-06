# Configurar el área de clientes

El portal usa Supabase para el inicio de sesión, las citas y el chat. El plan Free sirve para probarlo sin coste; revisa sus límites y condiciones actuales antes de publicar la web. No se necesita guardar ninguna clave secreta en este proyecto.

## 1. Crear el proyecto

1. Crea una cuenta en [supabase.com](https://supabase.com) y crea un proyecto nuevo.
2. Guarda la contraseña de la base de datos en un gestor de contraseñas; no la añadas a los archivos de la web.
3. En **SQL Editor**, abre `supabase/schema.sql` de este proyecto, copia su contenido, pégalo y pulsa **Run**.
4. En **Project Settings → API**, copia el **Project URL** y la clave pública **anon / publishable**.
5. Pega esos dos valores en `js/cliente-config.js`, en `SUPABASE_URL` y `SUPABASE_ANON_KEY`.

La clave pública se puede usar en el navegador; las políticas de la base de datos limitan lo que puede hacer cada usuario. **Nunca** pongas en `cliente-config.js` una `service_role`, `secret` key ni la contraseña de la base de datos.

Si el proyecto ya estaba creado, vuelve a ejecutar el `supabase/schema.sql` actualizado para habilitar la bandeja del entrenador, los contadores de mensajes sin leer y el marcado de conversaciones leídas.

## 2. Crear el administrador

1. En Supabase, abre **Authentication → Settings** y desactiva **Allow new users to sign up**. El portal no tiene registro público.
2. En **Authentication → Users**, crea la cuenta `admin@gmail.com` con una contraseña segura y única. No uses `admin` como contraseña, ni siquiera para pruebas.
3. En **SQL Editor**, cambia el perfil creado automáticamente al rol de administrador:

   ```sql
   update public.profiles
   set role = 'admin', full_name = 'Administrador'
   where id = (select id from auth.users where email = 'admin@gmail.com');
   ```

4. Desde la raíz del proyecto, inicia sesión y vincula Supabase CLI al proyecto; sustituye el identificador por el **Project ref** que aparece en la URL del proyecto:

   ```powershell
   supabase login
   supabase link --project-ref TU_PROJECT_REF
   supabase functions deploy admin-create-client
   ```

   La función usa las variables seguras del entorno de Supabase. No copies una clave `service_role` a la web ni a sus archivos.

5. Inicia sesión en el portal con la cuenta administradora. Aparecerá el formulario para crear cuentas de clientes. El perfil de cada cuenta nueva se crea automáticamente con el rol `client`.
6. Para crear la cuenta del entrenador, añádela desde **Authentication → Users** y, en **SQL Editor**, asigna el rol `trainer` (sustituye correo y nombre):

   ```sql
   update public.profiles
   set role = 'trainer', full_name = 'Nombre del entrenador'
   where id = (select id from auth.users where email = 'entrenador@ejemplo.com');
   ```

7. El entrenador inicia sesión en esta página. Puede consultar clientes, añadir citas y conversar con ellos. El cliente solo puede consultar sus citas y sus mensajes.

El administrador solo puede crear clientes desde el formulario. La Edge Function valida la sesión y el rol `admin` en el servidor antes de usar la API privilegiada de Supabase. Usa contraseñas temporales únicas y compártelas de forma segura; pide a cada usuario que las cambie.

## 3. Probar el portal

Sirve la carpeta del proyecto desde un servidor local (los módulos de JavaScript no funcionan correctamente abriendo el HTML como `file://`). Desde la raíz del proyecto puedes ejecutar:

```powershell
py -m http.server 8000
```

Abre `http://localhost:8000/cliente/`. Para probar el restablecimiento de contraseña, añade `http://localhost:8000/cliente/index.html` a **Authentication → URL Configuration → Redirect URLs**. Al publicar la web, añade también la URL HTTPS definitiva.

## Qué incluye y qué falta para producción

- Calendario mensual, vista de citas, bandeja de conversaciones del entrenador con último mensaje y pendientes, chat entre entrenador y cliente, y actualizaciones en tiempo real.
- Inicio de sesión, cierre de sesión y solicitud de restablecimiento de contraseña por correo.
- La política de base de datos impide el registro desde la web, limita las citas al cliente correspondiente y reserva la escritura de citas para el entrenador.
- La web carga Supabase JS desde jsDelivr; el navegador necesita conexión a internet.
- Configura un proveedor SMTP propio para correos fiables y revisa privacidad, copias de seguridad y límites del plan antes de usar datos reales.
