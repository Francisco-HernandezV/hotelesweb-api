// Datos del panel: hotel, habitaciones y reservaciones del usuario que inició sesión.
import { query, one } from "../lib/db.js";
import { HttpError } from "../lib/http.js";
import { requireUser, usuarioPublico } from "../lib/auth.js";
import { texto, exigir, leerHabitacion } from "../lib/validate.js";

export const SQL_HOTEL = `SELECT slug AS id, nombre, descripcion, direccion, telefono,
  check_in AS "checkIn", check_out AS "checkOut", servicios, publicado, actualizado FROM hotels`;
export const SQL_HABITACIONES = `SELECT numero AS id, piso, tipo, capacidad, precio FROM rooms`;
export const SQL_RESERVAS = `SELECT r.codigo, r.nombre, r.telefono, r.correo, r.adultos, r.ninos,
    ro.numero AS habitacion, to_char(r.entrada, 'YYYY-MM-DD') AS entrada, to_char(r.salida, 'YYYY-MM-DD') AS salida,
    r.estado, r.canal, r.notas,
    COALESCE((SELECT json_agg(json_build_object('fecha', h.fecha, 'texto', h.texto, 'usuario', h.usuario) ORDER BY h.fecha, h.id)
                FROM reservation_history h WHERE h.reservation_id = r.id), '[]'::json) AS historial
  FROM reservations r JOIN rooms ro ON ro.id = r.room_id`;

/** GET /panel — todo lo que necesita el panel en una sola petición */
export async function panel({ req }) {
  const u = await requireUser(req);
  const [hotel, habitaciones, reservaciones] = await Promise.all([
    one(`${SQL_HOTEL} WHERE id = $1::int`, [u.hotel_id]),
    query(`${SQL_HABITACIONES} WHERE hotel_id = $1::int ORDER BY piso, numero`, [u.hotel_id]),
    query(`${SQL_RESERVAS} WHERE r.hotel_id = $1::int ORDER BY r.entrada, r.codigo`, [u.hotel_id]),
  ]);
  return { usuario: usuarioPublico(u), hotel, habitaciones, reservaciones };
}

/** PUT /hotel — información pública del hotel (solo administrador) */
export async function updateHotel({ req, body }) {
  const u = await requireUser(req, ["admin"]);
  const d = {
    nombre: texto(body.nombre, 120),
    descripcion: texto(body.descripcion, 1000),
    direccion: texto(body.direccion, 200),
    telefono: texto(body.telefono, 30),
    checkIn: texto(body.checkIn, 5) || "15:00",
    checkOut: texto(body.checkOut, 5) || "12:00",
    servicios: Array.isArray(body.servicios) ? [...new Set(body.servicios.map(s => texto(s, 40)).filter(Boolean))].slice(0, 20) : [],
    publicado: body.publicado === true,
  };
  const e = {};
  if (d.nombre.length < 3) e.nombre = "Escriba el nombre del hotel.";
  if (d.telefono.length < 7) e.telefono = "Escriba un teléfono de contacto.";
  if (!/^\d{2}:\d{2}$/.test(d.checkIn)) e.checkIn = "Hora no válida.";
  if (!/^\d{2}:\d{2}$/.test(d.checkOut)) e.checkOut = "Hora no válida.";
  exigir(e);
  const hotel = await one(
    `UPDATE hotels SET nombre = $2, descripcion = $3, direccion = $4, telefono = $5, check_in = $6, check_out = $7,
       servicios = $8::jsonb, publicado = $9::boolean, actualizado = now()
     WHERE id = $1::int
     RETURNING slug AS id, nombre, descripcion, direccion, telefono, check_in AS "checkIn", check_out AS "checkOut",
       servicios, publicado, actualizado`,
    [u.hotel_id, d.nombre, d.descripcion, d.direccion, d.telefono, d.checkIn, d.checkOut, JSON.stringify(d.servicios), d.publicado]);
  return { hotel };
}

/** POST /rooms — agregar habitación */
export async function createRoom({ req, body }) {
  const u = await requireUser(req, ["admin"]);
  const h = leerHabitacion(body);
  if (await one(`SELECT 1 FROM rooms WHERE hotel_id = $1::int AND numero = $2`, [u.hotel_id, h.numero]))
    throw new HttpError(409, `Ya existe la habitación ${h.numero}.`, { campos: { numero: "Ese número ya existe." } });
  const hab = await one(
    `INSERT INTO rooms (hotel_id, numero, piso, tipo, capacidad, precio) VALUES ($1::int, $2, $3::int, $4, $5::int, $6::int)
     RETURNING numero AS id, piso, tipo, capacidad, precio`,
    [u.hotel_id, h.numero, h.piso, h.tipo, h.capacidad, h.precio]);
  await one(`UPDATE hotels SET actualizado = now() WHERE id = $1::int RETURNING id`, [u.hotel_id]);
  return { status: 201, body: { habitacion: hab } };
}

/** PUT /rooms/:numero — cambiar piso, tipo, capacidad o precio */
export async function updateRoom({ req, body, params }) {
  const u = await requireUser(req, ["admin"]);
  const h = leerHabitacion(body, false);
  const hab = await one(
    `UPDATE rooms SET piso = $3::int, tipo = $4, capacidad = $5::int, precio = $6::int
     WHERE hotel_id = $1::int AND numero = $2
     RETURNING numero AS id, piso, tipo, capacidad, precio`,
    [u.hotel_id, params[0], h.piso, h.tipo, h.capacidad, h.precio]);
  if (!hab) throw new HttpError(404, "No existe esa habitación.");
  await one(`UPDATE hotels SET actualizado = now() WHERE id = $1::int RETURNING id`, [u.hotel_id]);
  return { habitacion: hab };
}

/** DELETE /rooms/:numero — solo si nunca tuvo reservaciones */
export async function deleteRoom({ req, params }) {
  const u = await requireUser(req, ["admin"]);
  const hab = await one(`SELECT id FROM rooms WHERE hotel_id = $1::int AND numero = $2`, [u.hotel_id, params[0]]);
  if (!hab) throw new HttpError(404, "No existe esa habitación.");
  const usada = await one(`SELECT 1 FROM reservations WHERE room_id = $1::int LIMIT 1`, [hab.id]);
  if (usada) throw new HttpError(409, "No se puede eliminar: la habitación tiene reservaciones registradas.");
  await one(`DELETE FROM rooms WHERE id = $1::int RETURNING id`, [hab.id]);
  return { ok: true };
}
