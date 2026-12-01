// Servidor local para desarrollo: `npm run dev` (necesita un archivo .env con DATABASE_URL y AUTH_SECRET).
// Usa exactamente la misma función que Vercel (api/index.js).
import http from "node:http";
import { readFileSync, existsSync } from "node:fs";

if (existsSync(".env")) {
  for (const linea of readFileSync(".env", "utf8").split(/\r?\n/)) {
    const m = linea.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}
const { default: handler } = await import("./api/index.js");
const PUERTO = Number(process.env.PORT || 3000);
http.createServer((req, res) => handler(req, res)).listen(PUERTO, () =>
  console.log(`API en http://localhost:${PUERTO}  (pruebe /health)`));
