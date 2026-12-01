// Catálogo público: no requiere sesión. Solo muestra hoteles publicados y sin datos de reservaciones.
import { query, one } from "../lib/db.js";
import { HttpError } from "../lib/http.js";

const SQL_PUBLICO = `SELECT h.slug AS id, h.nombre, h.descripcion, h.direccion, h.telefono,
    h.check_in AS "checkIn", h.check_out AS "checkOut", h.servicios, h.actualizado,
    COALESCE((SELECT json_agg(t ORDER BY t.precio) FROM (
        SELECT tipo, MAX(capacidad) AS capacidad, MIN(precio) AS precio FROM rooms WHERE hotel_id = h.id GROUP BY tipo
      ) t), '[]'::json) AS tipos
  FROM hotels h
  WHERE h.publicado AND EXISTS (SELECT 1 FROM rooms r WHERE r.hotel_id = h.id)`;

/** GET /public/hotels */
export async function listPublic() {
  return { hoteles: await query(`${SQL_PUBLICO} ORDER BY h.nombre`) };
}

/** GET /public/hotels/:slug */
export async function getPublic({ params }) {
  const hotel = await one(`${SQL_PUBLICO} AND h.slug = $1`, [params[0]]);
  if (!hotel) throw new HttpError(404, "Este hotel no está disponible en el catálogo.");
  return { hotel };
}

/** GET /health — comprueba que la API y la base respondan */
export async function health() {
  const r = await one(`SELECT now() AS hora`);
  return { ok: true, hora: r.hora };
}
