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

## 2. Cerrar el registro público y crear cuentas

1. En Supabase, abre **Authentication → Settings** y desactiva **Allow new users to sign up**. El portal no tiene registro público.
2. En **Authentication → Users**, el administrador crea cada cuenta de cliente con su correo y contraseña. La web crea automáticamente el perfil con rol `client`.
3. En **SQL Editor**, guarda el nombre que verá el entrenador en el calendario y el chat (repite la consulta para cada cliente):

   ```sql
   update public.profiles
   set full_name = 'Nombre del cliente'
   where id = (select id from auth.users where email = 'cliente@ejemplo.com');
   ```

4. Para crear la cuenta del entrenador, añádela del mismo modo y luego, en **SQL Editor**, asigna el rol `trainer` (sustituye correo y nombre):

   ```sql
   update public.profiles
   set role = 'trainer', full_name = 'Nombre del entrenador'
   where id = (select id from auth.users where email = 'entrenador@ejemplo.com');
   ```

5. El entrenador inicia sesión en esta página. Puede consultar clientes, añadir citas y conversar con ellos. El cliente solo puede consultar sus citas y sus mensajes.

Las cuentas nuevas son clientes por defecto. El rol `admin` sirve para administración desde Supabase; no da acceso al calendario ni al chat del portal. Comunica las contraseñas iniciales de forma segura y pide a cada usuario que las cambie.

## 3. Probarlo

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
