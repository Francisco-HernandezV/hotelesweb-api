// Autenticación sin librerías: contraseñas con scrypt y tokens firmados (HMAC-SHA256, formato JWT).
import crypto from "node:crypto";
import { HttpError } from "./http.js";
import { one } from "./db.js";

const N = 16384, KEYLEN = 64, HORAS_SESION = 12;

export function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(password, salt, KEYLEN, { N, r: 8, p: 1 });
  return `scrypt$${N}$${salt.toString("base64")}$${hash.toString("base64")}`;
}

export function verifyPassword(password, stored) {
  try {
    const [alg, n, s, h] = String(stored).split("$");
    if (alg !== "scrypt") return false;
    const esperado = Buffer.from(h, "base64");
    const calculado = crypto.scryptSync(password, Buffer.from(s, "base64"), esperado.length, { N: Number(n), r: 8, p: 1 });
    return crypto.timingSafeEqual(esperado, calculado);
  } catch {
    return false;
  }
}

// Hash de relleno para que un correo inexistente tarde lo mismo que uno existente.
const HASH_FALSO = hashPassword(crypto.randomBytes(12).toString("hex"));
export function verificarSinUsuario(password) { verifyPassword(password, HASH_FALSO); return false; }

function secreto() {
  const s = process.env.AUTH_SECRET;
  if (!s || s.length < 32) throw new HttpError(500, "Falta configurar AUTH_SECRET (mínimo 32 caracteres).");
  return s;
}
const b64u = v => Buffer.from(v).toString("base64url");

export function signToken(payload) {
  const cuerpo = { ...payload, exp: Math.floor(Date.now() / 1000) + HORAS_SESION * 3600 };
  const cabecera = b64u(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const datos = b64u(JSON.stringify(cuerpo));
  const firma = crypto.createHmac("sha256", secreto()).update(`${cabecera}.${datos}`).digest("base64url");
  return `${cabecera}.${datos}.${firma}`;
}

export function verifyToken(token) {
  const partes = String(token || "").split(".");
  if (partes.length !== 3) return null;
  const [cabecera, datos, firma] = partes;
  const esperada = crypto.createHmac("sha256", secreto()).update(`${cabecera}.${datos}`).digest();
  const recibida = Buffer.from(firma, "base64url");
  if (recibida.length !== esperada.length || !crypto.timingSafeEqual(recibida, esperada)) return null;
  try {
    const payload = JSON.parse(Buffer.from(datos, "base64url").toString("utf8"));
    if (!payload.exp || payload.exp < Math.floor(Date.now() / 1000)) return null;
    return payload;
  } catch {
    return null;
  }
}

/** Exige sesión válida. Lee el usuario de la base para respetar bajas y cambios de rol. */
export async function requireUser(req, roles = null) {
  const h = req.headers.authorization || "";
  const token = h.startsWith("Bearer ") ? h.slice(7) : "";
  const payload = token ? verifyToken(token) : null;
  if (!payload) throw new HttpError(401, "Inicie sesión para continuar.");
  const u = await one(
    `SELECT u.id, u.nombre, u.email, u.rol, u.activo, u.hotel_id, h.nombre AS hotel_nombre, h.slug AS hotel_slug
       FROM users u JOIN hotels h ON h.id = u.hotel_id WHERE u.id = $1::int`, [payload.sub]);
  if (!u || !u.activo) throw new HttpError(401, "La sesión ya no es válida. Inicie sesión de nuevo.");
  if (roles && !roles.includes(u.rol)) throw new HttpError(403, "Su usuario no tiene permiso para esta acción.");
  return u;
}

export function usuarioPublico(u) {
  return { id: u.id, nombre: u.nombre, email: u.email, rol: u.rol, hotel: { id: u.hotel_slug, nombre: u.hotel_nombre } };
}
