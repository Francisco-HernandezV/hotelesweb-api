// Registro de hotel, inicio de sesión y usuarios del hotel.
import { query, one } from "../lib/db.js";
import { HttpError } from "../lib/http.js";
import { hashPassword, verifyPassword, verificarSinUsuario, signToken, requireUser, usuarioPublico } from "../lib/auth.js";
import { texto, esCorreo, exigir, slugDe } from "../lib/validate.js";

const HABITACIONES_EJEMPLO = [
  ["101", 1, "Sencilla", 2, 650], ["102", 1, "Sencilla", 2, 650], ["103", 1, "Doble", 4, 780],
  ["104", 1, "Doble", 4, 780], ["201", 2, "Doble", 4, 850], ["202", 2, "Doble", 4, 900],
  ["203", 2, "Suite", 4, 1100], ["204", 2, "Familiar", 6, 900],
].map(([numero, piso, tipo, capacidad, precio]) => ({ numero, piso, tipo, capacidad, precio }));

function validarContrasena(p) {
  if (p.length < 8) return "Use al menos 8 caracteres.";
  if (!/[A-Za-z]/.test(p) || !/\d/.test(p)) return "Use letras y números.";
  return null;
}

async function slugLibre(nombre) {
  const base = slugDe(nombre);
  const usados = new Set((await query(
    `SELECT slug FROM hotels WHERE slug = $1 OR slug LIKE $2`, [base, base + "-%"])).map(r => r.slug));
  if (!usados.has(base)) return base;
  for (let i = 2; i < 1000; i++) if (!usados.has(`${base}-${i}`)) return `${base}-${i}`;
  return `${base}-${Date.now()}`;
}

/** POST /auth/register — crea el hotel y su cuenta de administrador. */
export async function register({ body }) {
  const d = {
    hotelNombre: texto(body.hotelNombre, 120),
    nombre: texto(body.nombre, 120),
    email: texto(body.email, 120).toLowerCase(),
    password: String(body.password ?? ""),
    ejemplo: body.habitacionesEjemplo !== false,
  };
  const e = {};
  if (d.hotelNombre.length < 3) e.hotelNombre = "Escriba el nombre del hotel.";
  if (d.nombre.length < 3) e.nombre = "Escriba su nombre.";
  if (!esCorreo(d.email)) e.email = "Escriba un correo válido.";
  const errPass = validarContrasena(d.password);
  if (errPass) e.password = errPass;
  exigir(e);

  if (await one(`SELECT 1 FROM users WHERE email = $1`, [d.email]))
    throw new HttpError(409, "Ya existe una cuenta con ese correo.", { campos: { email: "Este correo ya está registrado." } });

  const slug = await slugLibre(d.hotelNombre);
  const fila = await one(
    `WITH h AS (
       INSERT INTO hotels (slug, nombre) VALUES ($1, $2) RETURNING id
     ), u AS (
       INSERT INTO users (hotel_id, nombre, email, password_hash, rol)
       SELECT id, $3::text, $4::text, $5::text, 'admin' FROM h RETURNING id
     ), hab AS (
       INSERT INTO rooms (hotel_id, numero, piso, tipo, capacidad, precio)
       SELECT h.id, x.numero, x.piso, x.tipo, x.capacidad, x.precio
         FROM h, jsonb_to_recordset($6::jsonb) AS x(numero text, piso int, tipo text, capacidad int, precio int)
       RETURNING id
     )
     SELECT u.id FROM u`,
    [slug, d.hotelNombre, d.nombre, d.email, hashPassword(d.password), JSON.stringify(d.ejemplo ? HABITACIONES_EJEMPLO : [])]);

  const usuario = { id: fila.id, nombre: d.nombre, email: d.email, rol: "admin", hotel: { id: slug, nombre: d.hotelNombre } };
  return { status: 201, body: { token: signToken({ sub: fila.id }), usuario } };
}

/** POST /auth/login */
export async function login({ body }) {
  const email = texto(body.email, 120).toLowerCase();
  const password = String(body.password ?? "");
  if (!email || !password) throw new HttpError(400, "Escriba su correo y contraseña.");
  const u = await one(
    `SELECT u.id, u.nombre, u.email, u.rol, u.activo, u.password_hash, h.nombre AS hotel_nombre, h.slug AS hotel_slug
       FROM users u JOIN hotels h ON h.id = u.hotel_id WHERE u.email = $1`, [email]);
  const ok = u ? verifyPassword(password, u.password_hash) : verificarSinUsuario(password);
  if (!ok) throw new HttpError(401, "Correo o contraseña incorrectos.");
  if (!u.activo) throw new HttpError(403, "Esta cuenta está desactivada. Hable con el administrador del hotel.");
  return { token: signToken({ sub: u.id }), usuario: usuarioPublico(u) };
}

/** GET /auth/me */
export async function me({ req }) {
  return { usuario: usuarioPublico(await requireUser(req)) };
}

/** GET /users — solo administrador */
export async function listUsers({ req }) {
  const yo = await requireUser(req, ["admin"]);
  const usuarios = await query(
    `SELECT id, nombre, email, rol, activo FROM users WHERE hotel_id = $1::int ORDER BY rol, nombre`, [yo.hotel_id]);
  return { usuarios };
}

/** POST /users — el administrador crea cuentas para recepción */
export async function createUser({ req, body }) {
  const yo = await requireUser(req, ["admin"]);
  const d = {
    nombre: texto(body.nombre, 120),
    email: texto(body.email, 120).toLowerCase(),
    password: String(body.password ?? ""),
    rol: body.rol === "admin" ? "admin" : "recepcion",
  };
  const e = {};
  if (d.nombre.length < 3) e.nombre = "Escriba el nombre.";
  if (!esCorreo(d.email)) e.email = "Escriba un correo válido.";
  const errPass = validarContrasena(d.password);
  if (errPass) e.password = errPass;
  exigir(e);
  if (await one(`SELECT 1 FROM users WHERE email = $1`, [d.email]))
    throw new HttpError(409, "Ya existe una cuenta con ese correo.", { campos: { email: "Este correo ya está registrado." } });
  const u = await one(
    `INSERT INTO users (hotel_id, nombre, email, password_hash, rol) VALUES ($1::int, $2, $3, $4, $5)
     RETURNING id, nombre, email, rol, activo`,
    [yo.hotel_id, d.nombre, d.email, hashPassword(d.password), d.rol]);
  return { status: 201, body: { usuario: u } };
}

/** PUT /users/:id — activar o desactivar una cuenta */
export async function updateUser({ req, body, params }) {
  const yo = await requireUser(req, ["admin"]);
  const id = Number(params[0]);
  if (id === yo.id) throw new HttpError(400, "No puede desactivar su propia cuenta.");
  const u = await one(
    `UPDATE users SET activo = $3::boolean WHERE id = $1::int AND hotel_id = $2::int
     RETURNING id, nombre, email, rol, activo`, [id, yo.hotel_id, body.activo === true]);
  if (!u) throw new HttpError(404, "No existe ese usuario.");
  return { usuario: u };
}
