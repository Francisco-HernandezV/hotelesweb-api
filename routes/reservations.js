// Reservaciones: registrar, editar, confirmar y cancelar.
// La base de datos impide dos reservaciones confirmadas que compartan noches (restricción sin_doble_confirmacion).
import { one, query } from "../lib/db.js";
import { HttpError } from "../lib/http.js";
import { requireUser } from "../lib/auth.js";
import { leerReserva, fechaCorta, noches, texto } from "../lib/validate.js";
import { SQL_RESERVAS } from "./hotel.js";

async function habitacionDe(hotelId, numero) {
  const h = await one(`SELECT id, numero, capacidad FROM rooms WHERE hotel_id = $1::int AND numero = $2`, [hotelId, numero]);
  if (!h) throw new HttpError(400, "Esa habitación no existe.", { campos: { habitacion: "Elija una habitación válida." } });
  return h;
}

/** Reservaciones activas de la habitación que comparten al menos una noche. */
async function cruces(roomId, entrada, salida, excluirCodigo = null) {
  return query(
    `SELECT codigo, estado, to_char(entrada, 'YYYY-MM-DD') AS entrada, to_char(salida, 'YYYY-MM-DD') AS salida
       FROM reservations
      WHERE room_id = $1::int AND estado <> 'Cancelada'
        AND entrada < $3::date AND $2::date < salida
        AND codigo IS DISTINCT FROM $4::text
      ORDER BY (estado = 'Confirmada') DESC, entrada`,
    [roomId, entrada, salida, excluirCodigo]);
}

function errorChoque(c, entrada, salida, numero) {
  const comunes = noches(entrada, salida).filter(n => n >= c.entrada && n < c.salida).map(fechaCorta);
  return new HttpError(409,
    `No se puede confirmar: la habitación ${numero} ya está confirmada para ${c.codigo} (${fechaCorta(c.entrada)} a ${fechaCorta(c.salida)}). Chocan la(s) noche(s) ${comunes.join(", ")}.`,
    { conflicto: c, noches: comunes });
}

async function devolver(hotelId, codigo) {
  return one(`${SQL_RESERVAS} WHERE r.hotel_id = $1::int AND r.codigo = $2`, [hotelId, codigo]);
}

/** POST /reservations */
export async function createReservation({ req, body }) {
  const u = await requireUser(req);
  const r = leerReserva(body);
  const hab = await habitacionDe(u.hotel_id, r.habitacion);
  if (r.adultos + r.ninos > hab.capacidad)
    throw new HttpError(400, "Faltan datos o hay datos por corregir.", { campos: { adultos: `La habitación ${hab.numero} es para máximo ${hab.capacidad} personas.` } });
  const choques = await cruces(hab.id, r.entrada, r.salida);
  const confirmada = choques.find(c => c.estado === "Confirmada");
  if (r.estado === "Confirmada" && confirmada) throw errorChoque(confirmada, r.entrada, r.salida, hab.numero);

  const historia = `Registrada como ${r.estado.toLowerCase()} · Hab. ${hab.numero}, ${fechaCorta(r.entrada)} a ${fechaCorta(r.salida)} · canal ${r.canal}.`;
  // El código (R01, R02…) se calcula en la misma sentencia; si dos personas guardan a la vez, se reintenta.
  for (let intento = 0; intento < 3; intento++) {
    try {
      const fila = await one(
        `WITH nueva AS (
           INSERT INTO reservations (hotel_id, codigo, room_id, nombre, telefono, correo, adultos, ninos, entrada, salida, estado, canal, notas)
           VALUES ($1::int,
             (SELECT 'R' || lpad((COALESCE(MAX(substring(codigo FROM 2)::int), 0) + 1)::text, 2, '0')
                FROM reservations WHERE hotel_id = $1::int AND codigo ~ '^R[0-9]+$'),
             $2::int, $3, $4, $5, $6::int, $7::int, $8::date, $9::date, $10, $11, $12)
           RETURNING id, codigo
         ), hist AS (
           INSERT INTO reservation_history (reservation_id, usuario, texto) SELECT id, $13::text, $14::text FROM nueva RETURNING id
         )
         SELECT codigo FROM nueva`,
        [u.hotel_id, hab.id, r.nombre, r.telefono, r.correo, r.adultos, r.ninos, r.entrada, r.salida, r.estado, r.canal, r.notas, u.nombre, historia]);
      const avisos = choques.length ? [`Hay otra solicitud para esas noches: ${choques.map(c => c.codigo).join(", ")}. Solo una se podrá confirmar.`] : [];
      return { status: 201, body: { reservacion: await devolver(u.hotel_id, fila.codigo), avisos } };
    } catch (e) {
      if (e.code === "23505" && intento < 2) continue;
      throw e;
    }
  }
}

/** PUT /reservations/:codigo — editar datos, fechas, habitación o estado */
export async function updateReservation({ req, body, params }) {
  const u = await requireUser(req);
  const actual = await devolver(u.hotel_id, params[0]);
  if (!actual) throw new HttpError(404, "No existe esa reservación.");
  if (actual.estado === "Cancelada") throw new HttpError(409, "Una reservación cancelada no se puede editar.");
  const r = leerReserva(body);
  const hab = await habitacionDe(u.hotel_id, r.habitacion);
  if (r.adultos + r.ninos > hab.capacidad)
    throw new HttpError(400, "Faltan datos o hay datos por corregir.", { campos: { adultos: `La habitación ${hab.numero} es para máximo ${hab.capacidad} personas.` } });
  if (r.estado === "Confirmada") {
    const c = (await cruces(hab.id, r.entrada, r.salida, actual.codigo)).find(x => x.estado === "Confirmada");
    if (c) throw errorChoque(c, r.entrada, r.salida, hab.numero);
  }

  const cambios = [];
  if (actual.entrada !== r.entrada || actual.salida !== r.salida)
    cambios.push(`Fechas cambiadas de ${fechaCorta(actual.entrada)}–${fechaCorta(actual.salida)} a ${fechaCorta(r.entrada)}–${fechaCorta(r.salida)}`);
  if (actual.habitacion !== hab.numero) cambios.push(`Habitación cambiada de ${actual.habitacion} a ${hab.numero}`);
  if (actual.estado !== r.estado) cambios.push(`Estado cambiado de ${actual.estado.toLowerCase()} a ${r.estado.toLowerCase()}`);
  if (actual.nombre !== r.nombre || actual.telefono !== r.telefono || actual.correo !== r.correo || actual.adultos !== r.adultos || actual.ninos !== r.ninos)
    cambios.push("Datos del huésped actualizados");
  if (actual.canal !== r.canal || actual.notas !== r.notas) cambios.push("Canal o notas actualizados");
  const historia = cambios.length ? cambios.join(". ") + "." : "";

  const fila = await one(
    `WITH upd AS (
       UPDATE reservations SET room_id = $3::int, nombre = $4, telefono = $5, correo = $6, adultos = $7::int, ninos = $8::int,
         entrada = $9::date, salida = $10::date, estado = $11, canal = $12, notas = $13, actualizado = now()
       WHERE hotel_id = $1::int AND codigo = $2 AND estado <> 'Cancelada'
       RETURNING id
     ), hist AS (
       INSERT INTO reservation_history (reservation_id, usuario, texto) SELECT id, $14::text, $15::text FROM upd WHERE $15::text <> '' RETURNING id
     )
     SELECT id FROM upd`,
    [u.hotel_id, actual.codigo, hab.id, r.nombre, r.telefono, r.correo, r.adultos, r.ninos, r.entrada, r.salida, r.estado, r.canal, r.notas, u.nombre, historia]);
  if (!fila) throw new HttpError(409, "La reservación cambió mientras la editaba. Recargue la página.");
  return { reservacion: await devolver(u.hotel_id, actual.codigo) };
}

/** POST /reservations/:codigo/confirm */
export async function confirmReservation({ req, params }) {
  const u = await requireUser(req);
  const actual = await devolver(u.hotel_id, params[0]);
  if (!actual) throw new HttpError(404, "No existe esa reservación.");
  if (actual.estado !== "Pendiente") throw new HttpError(409, `La reservación ya está ${actual.estado.toLowerCase()}.`);
  const hab = await habitacionDe(u.hotel_id, actual.habitacion);
  const c = (await cruces(hab.id, actual.entrada, actual.salida, actual.codigo)).find(x => x.estado === "Confirmada");
  if (c) throw errorChoque(c, actual.entrada, actual.salida, hab.numero);
  const fila = await one(
    `WITH upd AS (
       UPDATE reservations SET estado = 'Confirmada', actualizado = now()
       WHERE hotel_id = $1::int AND codigo = $2 AND estado = 'Pendiente' RETURNING id
     ), hist AS (
       INSERT INTO reservation_history (reservation_id, usuario, texto) SELECT id, $3::text, 'Confirmada por el hotel.' FROM upd RETURNING id
     )
     SELECT id FROM upd`, [u.hotel_id, actual.codigo, u.nombre]);
  if (!fila) throw new HttpError(409, "La reservación cambió. Recargue la página.");
  return { reservacion: await devolver(u.hotel_id, actual.codigo) };
}

/** POST /reservations/:codigo/cancel */
export async function cancelReservation({ req, body, params }) {
  const u = await requireUser(req);
  const motivo = texto(body.motivo, 200);
  const fila = await one(
    `WITH upd AS (
       UPDATE reservations SET estado = 'Cancelada', actualizado = now()
       WHERE hotel_id = $1::int AND codigo = $2 AND estado <> 'Cancelada' RETURNING id
     ), hist AS (
       INSERT INTO reservation_history (reservation_id, usuario, texto) SELECT id, $3::text, $4::text FROM upd RETURNING id
     )
     SELECT id FROM upd`, [u.hotel_id, params[0], u.nombre, motivo ? `Cancelada: ${motivo}` : "Cancelada."]);
  if (!fila) throw new HttpError(404, "No existe esa reservación o ya estaba cancelada.");
  return { reservacion: await devolver(u.hotel_id, params[0]) };
}
