// Utilidades HTTP: CORS, lectura del cuerpo JSON, respuestas y errores.

export class HttpError extends Error {
  constructor(status, message, extra = {}) {
    super(message);
    this.status = status;
    this.extra = extra;
  }
}

/** Orígenes permitidos: variable ALLOWED_ORIGINS (separados por coma) + localhost para desarrollo. */
export function cors(req, res) {
  const origin = req.headers.origin;
  const allowed = (process.env.ALLOWED_ORIGINS || "").split(",").map(s => s.trim()).filter(Boolean);
  const esLocal = origin && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
  if (origin && (allowed.includes(origin) || allowed.includes("*") || esLocal)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
  }
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,PUT,DELETE,OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
  res.setHeader("Access-Control-Max-Age", "86400");
}

export function send(res, status, data) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(data));
}

const LIMITE_CUERPO = 100 * 1024; // 100 KB

/** Lee el cuerpo como JSON. Funciona con o sin los helpers de Vercel (req.body). */
export async function readBody(req) {
  let pre;
  try { pre = req.body; } catch { throw new HttpError(400, "El cuerpo de la petición no es JSON válido."); }
  if (pre && typeof pre === "object" && !Buffer.isBuffer(pre)) return pre;
  let texto = "";
  if (typeof pre === "string") texto = pre;
  else if (Buffer.isBuffer(pre)) texto = pre.toString("utf8");
  else {
    texto = await new Promise((resolve, reject) => {
      let total = 0;
      const partes = [];
      req.on("data", c => {
        total += c.length;
        if (total > LIMITE_CUERPO) { reject(new HttpError(413, "La petición es demasiado grande.")); req.destroy(); return; }
        partes.push(c);
      });
      req.on("end", () => resolve(Buffer.concat(partes).toString("utf8")));
      req.on("error", reject);
    });
  }
  if (!texto.trim()) return {};
  try {
    const obj = JSON.parse(texto);
    if (!obj || typeof obj !== "object" || Array.isArray(obj)) throw new Error();
    return obj;
  } catch {
    throw new HttpError(400, "El cuerpo de la petición no es JSON válido.");
  }
}

/** Convierte errores de PostgreSQL y propios en respuestas claras. */
export function handleError(res, err) {
  if (err instanceof HttpError) return send(res, err.status, { error: err.message, ...err.extra });
  const code = err && err.code;
  if (code === "23P01") return send(res, 409, { error: "La habitación ya está confirmada para otra reservación en esas noches." });
  if (code === "23505") return send(res, 409, { error: "Ya existe un registro con ese dato (duplicado)." });
  if (code === "23503") return send(res, 409, { error: "No se puede borrar: hay registros que dependen de este dato." });
  if (code === "23514" || code === "22P02" || code === "22007" || code === "22008")
    return send(res, 400, { error: "Hay datos con formato o valor no válido." });
  console.error("Error no controlado:", err);
  return send(res, 500, { error: "Error interno del servidor." });
}
