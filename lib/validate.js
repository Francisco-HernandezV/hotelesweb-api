// Validaciones y formatos compartidos por las rutas.
import { HttpError } from "./http.js";

export const ESTADOS = ["Pendiente", "Confirmada", "Cancelada"];
export const CANALES = ["WhatsApp", "Teléfono", "En persona", "Correo"];
const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

export const texto = (v, max = 200) => String(v ?? "").trim().slice(0, max);
export const entero = v => (Number.isInteger(Number(v)) && v !== "" && v !== null ? Number(v) : NaN);
export const esFecha = v => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v + "T00:00:00Z"))
  && new Date(v + "T00:00:00Z").toISOString().slice(0, 10) === v;
export const esCorreo = v => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);

export function fechaCorta(iso) {
  const [, m, d] = iso.split("-").map(Number);
  return `${d} ${MESES[m - 1]}`;
}
export function noches(entrada, salida) {
  const lista = [];
  for (let d = new Date(entrada + "T00:00:00Z"); d.toISOString().slice(0, 10) < salida; d.setUTCDate(d.getUTCDate() + 1))
    lista.push(d.toISOString().slice(0, 10));
  return lista;
}

/** Lanza 400 con los errores por campo si hay alguno. */
export function exigir(errores) {
  if (Object.keys(errores).length) throw new HttpError(400, "Faltan datos o hay datos por corregir.", { campos: errores });
}

/** Valida los datos de una reservación enviados por el panel. */
export function leerReserva(body) {
  const r = {
    nombre: texto(body.nombre, 120),
    telefono: String(body.telefono ?? "").replace(/[\s-]/g, ""),
    correo: texto(body.correo, 120),
    adultos: entero(body.adultos),
    ninos: body.ninos === undefined || body.ninos === "" ? 0 : entero(body.ninos),
    entrada: texto(body.entrada, 10),
    salida: texto(body.salida, 10),
    habitacion: texto(body.habitacion, 10),
    canal: texto(body.canal, 20) || "WhatsApp",
    estado: texto(body.estado, 20) || "Pendiente",
    notas: texto(body.notas, 500),
  };
  const e = {};
  if (r.nombre.length < 3) e.nombre = "Escriba el nombre del huésped.";
  if (!r.telefono) e.telefono = "Falta el teléfono.";
  else if (!/^\d{10}$/.test(r.telefono)) e.telefono = "El teléfono debe tener 10 dígitos.";
  if (r.correo && !esCorreo(r.correo)) e.correo = "Revise el correo.";
  if (!(r.adultos >= 1 && r.adultos <= 20)) e.adultos = "Debe haber al menos 1 adulto.";
  if (!(r.ninos >= 0 && r.ninos <= 20)) e.ninos = "Revise el número de niños.";
  if (!esFecha(r.entrada)) e.entrada = "Falta la fecha de entrada.";
  if (!esFecha(r.salida)) e.salida = "Falta la fecha de salida.";
  else if (esFecha(r.entrada) && r.salida <= r.entrada) e.salida = "La salida debe ser después de la entrada.";
  else if (esFecha(r.entrada) && noches(r.entrada, r.salida).length > 60) e.salida = "La estancia no puede pasar de 60 noches.";
  if (!r.habitacion) e.habitacion = "Elija una habitación.";
  if (!CANALES.includes(r.canal)) e.canal = "Canal no válido.";
  if (!["Pendiente", "Confirmada"].includes(r.estado)) e.estado = "El estado debe ser pendiente o confirmada.";
  exigir(e);
  return r;
}

export function leerHabitacion(body, conNumero = true) {
  const h = {
    numero: texto(body.numero, 10),
    piso: entero(body.piso),
    tipo: texto(body.tipo, 40),
    capacidad: entero(body.capacidad),
    precio: entero(body.precio),
  };
  const e = {};
  if (conNumero && !/^[A-Za-z0-9-]{1,10}$/.test(h.numero)) e.numero = "Use solo letras, números o guion (máx. 10).";
  if (!(h.piso >= 0 && h.piso <= 50)) e.piso = "Piso no válido.";
  if (h.tipo.length < 3) e.tipo = "Escriba el tipo de habitación.";
  if (!(h.capacidad >= 1 && h.capacidad <= 20)) e.capacidad = "Capacidad de 1 a 20 personas.";
  if (!(h.precio >= 100 && h.precio <= 100000)) e.precio = "El precio debe ser de al menos $100.";
  exigir(e);
  return h;
}

export function slugDe(nombre) {
  return nombre.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 50) || "hotel";
}
