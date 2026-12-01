# HotelesWeb · API (backend)

API de HotelesWeb: reservaciones por fecha para hoteles de Huejutla de Reyes y catálogo público.
Hecha **sin frameworks**: Node.js puro + PostgreSQL en **Neon**, desplegada como función de **Vercel**.

Bina 10 · Grupo B · Benilde Méndez Hernández y Francisco Hernández Valdés.

## Estructura

```
api/index.js          Única función de Vercel: recibe todas las rutas y las reparte
lib/db.js             Conexión a Neon (driver serverless por HTTP)
lib/auth.js           Contraseñas (scrypt) y sesiones (token firmado HMAC-SHA256)
lib/http.js           CORS, lectura de JSON y manejo de errores
lib/validate.js       Validaciones y formato de fechas
routes/               auth, hotel/habitaciones, reservaciones, catálogo público
sql/schema.sql        Tablas (ejecutar una vez en Neon)
sql/seed.sql          Datos de demostración ficticios (opcional)
dev-server.mjs        Servidor local para desarrollo
vercel.json           Envía todas las rutas a api/index.js
```

Única dependencia: `@neondatabase/serverless`.

## Rutas

| Método | Ruta | Quién | Qué hace |
|---|---|---|---|
| GET | `/health` | público | Comprueba API y base de datos |
| POST | `/auth/register` | público | Crea hotel + cuenta de administrador |
| POST | `/auth/login` | público | Inicia sesión, devuelve token |
| GET | `/auth/me` | sesión | Usuario actual |
| GET | `/panel` | sesión | Hotel, habitaciones y reservaciones |
| PUT | `/hotel` | admin | Información pública del hotel |
| POST / PUT / DELETE | `/rooms`, `/rooms/:numero` | admin | Habitaciones y tarifas |
| POST | `/reservations` | sesión | Registrar reservación |
| PUT | `/reservations/:codigo` | sesión | Editar (fechas, habitación, datos, estado) |
| POST | `/reservations/:codigo/confirm` | sesión | Confirmar |
| POST | `/reservations/:codigo/cancel` | sesión | Cancelar (queda en historial) |
| GET / POST / PUT | `/users`, `/users/:id` | admin | Cuentas de recepción, activar o desactivar |
| GET | `/public/hotels`, `/public/hotels/:slug` | público | Catálogo (solo hoteles publicados) |

La sesión se envía en la cabecera `Authorization: Bearer <token>` y dura 12 horas.

## Reglas importantes

- **No hay doble confirmación:** la base de datos tiene una restricción (`sin_doble_confirmacion`)
  que impide dos reservaciones confirmadas de la misma habitación con noches en común,
  aunque dos personas guarden al mismo tiempo.
- Una reservación del 10 al 12 ocupa las noches del 10 y del 11.
- Cada hotel solo ve sus propios datos. Las canceladas no se borran.
- Las contraseñas se guardan cifradas con scrypt, nunca en texto.

## Despliegue en Vercel + Neon

1. **GitHub:** cree un repositorio vacío llamado `hotelesweb-api` y suba esta carpeta (comandos abajo).
2. **Vercel → Add New → Project →** importe `hotelesweb-api`.
   Framework Preset: **Other**. No cambie Build Command ni Output. Pulse **Deploy**.
3. **Base de datos:** en el proyecto de Vercel → pestaña **Storage → Create Database → Neon**.
   Conéctela al proyecto. Vercel agrega sola la variable `DATABASE_URL`.
4. **Tablas:** desde Storage abra la base en Neon (**Open in Neon**) → **SQL Editor**.
   Pegue y ejecute `sql/schema.sql`. Si quiere datos de demostración, ejecute también `sql/seed.sql`.
5. **Variables:** Vercel → Settings → **Environment Variables**:
   - `AUTH_SECRET`: texto aleatorio de 32 caracteres o más (por ejemplo, de un generador de contraseñas).
   - `ALLOWED_ORIGINS`: la URL del frontend, por ejemplo `https://hotelesweb.vercel.app`.
6. **Redeploy** (Deployments → ⋯ → Redeploy) para que tome las variables.
7. Abra `https://SU-API.vercel.app/health`. Debe responder `{"ok":true,...}`.
   Abra también `https://SU-API.vercel.app/sql/seed.sql`: debe responder 404 (los archivos SQL no se publican).

### Subir a GitHub

```bash
cd backend
git init
git add .
git commit -m "API de HotelesWeb"
git branch -M main
git remote add origin https://github.com/Francisco-HernandezV/hotelesweb-api.git
git push -u origin main
```

Después de esto, cada `git push` vuelve a desplegar automáticamente.

## Cuentas de demostración (solo si ejecutó seed.sql)

| Correo | Contraseña | Rol |
|---|---|---|
| admin@hoteldemo.test | Demo2026 | Administrador |
| recepcion@hoteldemo.test | Recepcion2026 | Recepción |

Son públicas en este README: para uso real, desactívelas o borre el hotel de demostración.

## Desarrollo local (opcional)

Requiere Node.js 20 o superior.

```bash
npm install
cp .env.example .env     # y escriba su DATABASE_URL de Neon y un AUTH_SECRET
npm run dev              # API en http://localhost:3000
```
