// Conexión a PostgreSQL (Neon) con su driver serverless por HTTP.
// Cada consulta es una petición HTTPS: ideal para funciones de Vercel.

let driver = null;

/** Solo para pruebas locales: permite reemplazar el driver. */
export function setDriver(fn) { driver = fn; }

export async function query(text, params = []) {
  if (!driver) {
    const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
    if (!url) throw new Error("Falta la variable de entorno DATABASE_URL.");
    const { neon } = await import("@neondatabase/serverless");
    const sql = neon(url);
    driver = (t, p) => sql.query(t, p);
  }
  return driver(text, params);
}

export async function one(text, params = []) {
  const rows = await query(text, params);
  return rows[0] || null;
}
