// Genera sql/seed.sql con contraseñas cifradas. Uso: node tools/generar-seed.mjs
import { writeFileSync } from "node:fs";
import { hashPassword } from "../lib/auth.js";
const q = s => `'${String(s).replace(/'/g, "''")}'`;
const habsDemo = [["001",1,"Sencilla",2,650],["002",1,"Sencilla",2,650],["003",1,"Doble",4,780],["004",1,"Doble",4,780],["005",1,"Doble",4,850],
 ["006",2,"Doble",4,850],["007",2,"Doble",4,900],["008",2,"Doble",4,780],["009",2,"Doble",4,780],["010",2,"Sencilla",2,650],
 ["011",3,"Suite",4,1100],["012",3,"Suite",4,1100],["013",3,"Familiar",6,900],["014",3,"Familiar",6,900]];
const reservas = [
 ["R02","Huésped B","7710000002","008","2026-11-15","2026-11-17","Confirmada","Teléfono",2,0],
 ["R03","Huésped C","7710000003","009","2026-11-20","2026-11-22","Confirmada","Teléfono",2,1],
 ["R05","Huésped E","7710000005","003","2026-11-12","2026-11-15","Confirmada","WhatsApp",3,0],
 ["R06","Huésped F","7710000006","011","2026-11-14","2026-11-16","Pendiente","WhatsApp",2,0],
 ["R07","Huésped G","7710000007","005","2026-11-18","2026-11-19","Cancelada","En persona",1,0],
 ["R08","Huésped H","7710000008","013","2026-12-04","2026-12-07","Confirmada","Teléfono",4,2],
 ["R09","Huésped I","7710000009","002","2026-12-01","2026-12-03","Confirmada","WhatsApp",1,0],
 ["R10","Huésped J","7710000010","006","2026-12-02","2026-12-04","Pendiente","Teléfono",2,0]];
const otros = [
 ["hotel-ejemplo-plaza","Hotel Ejemplo Plaza","Hotel sencillo frente a una plaza, ideal para estancias cortas de trabajo.","Av. Ficticia 45, Centro, Huejutla de Reyes, Hgo.","771 000 0100",["Wifi","TV","Aire acondicionado"],[["1",1,"Sencilla",2,550],["2",1,"Doble",4,720]]],
 ["posada-ejemplo-huasteca","Posada Ejemplo Huasteca","Posada familiar con alberca y estacionamiento, cerca de la salida a la carretera.","Carretera Ficticia km 2, Huejutla de Reyes, Hgo.","771 000 0200",["Wifi","Estacionamiento","Alberca","Admite mascotas","Desayuno incluido"],[["A",1,"Doble",4,820],["B",1,"Familiar",6,1150]]]];

let s = `-- =========================================================
-- HotelesWeb · Datos de demostración (FICTICIOS)
-- Ejecutar DESPUÉS de schema.sql. Se puede volver a ejecutar: borra y recrea los hoteles de demostración.
-- Cuentas:  admin@hoteldemo.test / Demo2026      (administrador)
--           recepcion@hoteldemo.test / Recepcion2026  (recepción)
-- =========================================================
BEGIN;
DELETE FROM hotels WHERE slug IN ('hotel-demo-huejutla', ${otros.map(o => q(o[0])).join(", ")});

INSERT INTO hotels (slug, nombre, descripcion, direccion, telefono, servicios, publicado)
VALUES ('hotel-demo-huejutla', 'Hotel Demo Huejutla',
  'Hotel familiar a unas cuadras del centro, con habitaciones sencillas, dobles, suites y familiares.',
  'Calle Ficticia 123, Centro, Huejutla de Reyes, Hgo.', '771 000 0000',
  '["Wifi","Estacionamiento","Aire acondicionado","TV"]', true);

INSERT INTO users (hotel_id, nombre, email, password_hash, rol)
SELECT id, 'Administrador Demo', 'admin@hoteldemo.test', ${q(hashPassword("Demo2026"))}, 'admin' FROM hotels WHERE slug = 'hotel-demo-huejutla';
INSERT INTO users (hotel_id, nombre, email, password_hash, rol)
SELECT id, 'Recepción Demo', 'recepcion@hoteldemo.test', ${q(hashPassword("Recepcion2026"))}, 'recepcion' FROM hotels WHERE slug = 'hotel-demo-huejutla';

INSERT INTO rooms (hotel_id, numero, piso, tipo, capacidad, precio)
SELECT h.id, v.numero, v.piso, v.tipo, v.capacidad, v.precio FROM hotels h,
(VALUES ${habsDemo.map(([n,p,t,c,pr]) => `(${q(n)}, ${p}, ${q(t)}, ${c}, ${pr})`).join(",\n        ")}) AS v(numero, piso, tipo, capacidad, precio)
WHERE h.slug = 'hotel-demo-huejutla';

-- R02 y R03 corresponden a los casos C2 y C3 de la prueba. La habitación 007 queda libre del 10 al 12 de noviembre (caso C1).
INSERT INTO reservations (hotel_id, codigo, room_id, nombre, telefono, adultos, ninos, entrada, salida, estado, canal)
SELECT h.id, v.codigo, r.id, v.nombre, v.telefono, v.adultos, v.ninos, v.entrada::date, v.salida::date, v.estado, v.canal
FROM hotels h JOIN rooms r ON r.hotel_id = h.id,
(VALUES ${reservas.map(([c,n,t,hab,e,sa,est,can,a,ni]) => `(${q(c)}, ${q(n)}, ${q(t)}, ${q(hab)}, ${q(e)}, ${q(sa)}, ${q(est)}, ${q(can)}, ${a}, ${ni})`).join(",\n        ")})
  AS v(codigo, nombre, telefono, habitacion, entrada, salida, estado, canal, adultos, ninos)
WHERE h.slug = 'hotel-demo-huejutla' AND r.numero = v.habitacion;

INSERT INTO reservation_history (reservation_id, usuario, texto)
SELECT r.id, 'Datos de demostración', 'Registrada como ' || lower(r.estado) || ' (datos de prueba).'
FROM reservations r JOIN hotels h ON h.id = r.hotel_id WHERE h.slug = 'hotel-demo-huejutla';
`;
for (const [slug, nombre, desc, dir, tel, serv, habs] of otros) {
  s += `
INSERT INTO hotels (slug, nombre, descripcion, direccion, telefono, servicios, publicado)
VALUES (${q(slug)}, ${q(nombre)}, ${q(desc)}, ${q(dir)}, ${q(tel)}, ${q(JSON.stringify(serv))}, true);
INSERT INTO rooms (hotel_id, numero, piso, tipo, capacidad, precio)
SELECT h.id, v.numero, v.piso, v.tipo, v.capacidad, v.precio FROM hotels h,
(VALUES ${habs.map(([n,p,t,c,pr]) => `(${q(n)}, ${p}, ${q(t)}, ${c}, ${pr})`).join(", ")}) AS v(numero, piso, tipo, capacidad, precio)
WHERE h.slug = ${q(slug)};
`;
}
s += "\nCOMMIT;\n";
writeFileSync(new URL("../sql/seed.sql", import.meta.url), s);
console.log("sql/seed.sql generado");
