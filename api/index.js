// Única función de Vercel: recibe todas las rutas (ver vercel.json) y las reparte.
// Sin frameworks: solo Node.js y el driver de Neon.
import { cors, send, readBody, handleError, HttpError } from "../lib/http.js";
import { register, login, me, listUsers, createUser, updateUser } from "../routes/auth.js";
import { panel, updateHotel, createRoom, updateRoom, deleteRoom } from "../routes/hotel.js";
import { createReservation, updateReservation, confirmReservation, cancelReservation } from "../routes/reservations.js";
import { listPublic, getPublic, health } from "../routes/public.js";

const SEG = "([^/]+)";
const rutas = [
  ["GET",    "/health", health],
  ["POST",   "/auth/register", register],
  ["POST",   "/auth/login", login],
  ["GET",    "/auth/me", me],
  ["GET",    "/users", listUsers],
  ["POST",   "/users", createUser],
  ["PUT",    `/users/${SEG}`, updateUser],
  ["GET",    "/panel", panel],
  ["PUT",    "/hotel", updateHotel],
  ["POST",   "/rooms", createRoom],
  ["PUT",    `/rooms/${SEG}`, updateRoom],
  ["DELETE", `/rooms/${SEG}`, deleteRoom],
  ["POST",   "/reservations", createReservation],
  ["PUT",    `/reservations/${SEG}`, updateReservation],
  ["POST",   `/reservations/${SEG}/confirm`, confirmReservation],
  ["POST",   `/reservations/${SEG}/cancel`, cancelReservation],
  ["GET",    "/public/hotels", listPublic],
  ["GET",    `/public/hotels/${SEG}`, getPublic],
].map(([metodo, patron, fn]) => [metodo, new RegExp(`^${patron}$`), fn]);

export default async function handler(req, res) {
  cors(req, res);
  if (req.method === "OPTIONS") { res.statusCode = 204; return res.end(); }

  const url = new URL(req.url, "http://localhost");
  let ruta = url.pathname.replace(/\/+$/, "") || "/";
  if (ruta === "/api" || ruta.startsWith("/api/")) ruta = ruta.slice(4) || "/";
  if (ruta === "/") return send(res, 200, { nombre: "HotelesWeb API", estado: "ok", salud: "/health" });

  let metodoNoPermitido = false;
  for (const [metodo, re, fn] of rutas) {
    const m = ruta.match(re);
    if (!m) continue;
    if (metodo !== req.method) { metodoNoPermitido = true; continue; }
    try {
      const body = ["POST", "PUT"].includes(req.method) ? await readBody(req) : {};
      const params = m.slice(1).map(p => { try { return decodeURIComponent(p); } catch { throw new HttpError(400, "Ruta no válida."); } });
      const r = await fn({ req, res, body, params, query: url.searchParams });
      if (r && r.status && r.body) return send(res, r.status, r.body);
      return send(res, 200, r ?? { ok: true });
    } catch (err) {
      return handleError(res, err);
    }
  }
  return send(res, metodoNoPermitido ? 405 : 404, { error: metodoNoPermitido ? "Método no permitido." : "Ruta no encontrada." });
}
