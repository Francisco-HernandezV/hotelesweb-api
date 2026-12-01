-- =========================================================
-- HotelesWeb · Datos de demostración (FICTICIOS)
-- Ejecutar DESPUÉS de schema.sql. Se puede volver a ejecutar: borra y recrea los hoteles de demostración.
-- Cuentas:  admin@hoteldemo.test / Demo2026      (administrador)
--           recepcion@hoteldemo.test / Recepcion2026  (recepción)
-- =========================================================
BEGIN;
DELETE FROM hotels WHERE slug IN ('hotel-demo-huejutla', 'hotel-ejemplo-plaza', 'posada-ejemplo-huasteca');

INSERT INTO hotels (slug, nombre, descripcion, direccion, telefono, servicios, publicado)
VALUES ('hotel-demo-huejutla', 'Hotel Demo Huejutla',
  'Hotel familiar a unas cuadras del centro, con habitaciones sencillas, dobles, suites y familiares.',
  'Calle Ficticia 123, Centro, Huejutla de Reyes, Hgo.', '771 000 0000',
  '["Wifi","Estacionamiento","Aire acondicionado","TV"]', true);

INSERT INTO users (hotel_id, nombre, email, password_hash, rol)
SELECT id, 'Administrador Demo', 'admin@hoteldemo.test', 'scrypt$16384$3EBUhRY6y6ktvd21/87ADg==$Ff1OWKze2dRTu+POQV4c7RDyvGTQb0ZkqdaIGZ6DhQvOPAyhHZBinGy8FtjnPWKg2CuGOulpQ04WWCNPHNd4YA==', 'admin' FROM hotels WHERE slug = 'hotel-demo-huejutla';
INSERT INTO users (hotel_id, nombre, email, password_hash, rol)
SELECT id, 'Recepción Demo', 'recepcion@hoteldemo.test', 'scrypt$16384$37LJO5c5JW6xjVrPLnNv/g==$yN3Cvw3sZ1UIKgval3deQMN6wUBAUONfSf9aL3ov7UpdaHDV0R6EXzZIzVNrBH0J4YI5Q6ju1OJq7xEymbVYAA==', 'recepcion' FROM hotels WHERE slug = 'hotel-demo-huejutla';

INSERT INTO rooms (hotel_id, numero, piso, tipo, capacidad, precio)
SELECT h.id, v.numero, v.piso, v.tipo, v.capacidad, v.precio FROM hotels h,
(VALUES ('001', 1, 'Sencilla', 2, 650),
        ('002', 1, 'Sencilla', 2, 650),
        ('003', 1, 'Doble', 4, 780),
        ('004', 1, 'Doble', 4, 780),
        ('005', 1, 'Doble', 4, 850),
        ('006', 2, 'Doble', 4, 850),
        ('007', 2, 'Doble', 4, 900),
        ('008', 2, 'Doble', 4, 780),
        ('009', 2, 'Doble', 4, 780),
        ('010', 2, 'Sencilla', 2, 650),
        ('011', 3, 'Suite', 4, 1100),
        ('012', 3, 'Suite', 4, 1100),
        ('013', 3, 'Familiar', 6, 900),
        ('014', 3, 'Familiar', 6, 900)) AS v(numero, piso, tipo, capacidad, precio)
WHERE h.slug = 'hotel-demo-huejutla';

-- R02 y R03 corresponden a los casos C2 y C3 de la prueba. La habitación 007 queda libre del 10 al 12 de noviembre (caso C1).
INSERT INTO reservations (hotel_id, codigo, room_id, nombre, telefono, adultos, ninos, entrada, salida, estado, canal)
SELECT h.id, v.codigo, r.id, v.nombre, v.telefono, v.adultos, v.ninos, v.entrada::date, v.salida::date, v.estado, v.canal
FROM hotels h JOIN rooms r ON r.hotel_id = h.id,
(VALUES ('R02', 'Huésped B', '7710000002', '008', '2026-11-15', '2026-11-17', 'Confirmada', 'Teléfono', 2, 0),
        ('R03', 'Huésped C', '7710000003', '009', '2026-11-20', '2026-11-22', 'Confirmada', 'Teléfono', 2, 1),
        ('R05', 'Huésped E', '7710000005', '003', '2026-11-12', '2026-11-15', 'Confirmada', 'WhatsApp', 3, 0),
        ('R06', 'Huésped F', '7710000006', '011', '2026-11-14', '2026-11-16', 'Pendiente', 'WhatsApp', 2, 0),
        ('R07', 'Huésped G', '7710000007', '005', '2026-11-18', '2026-11-19', 'Cancelada', 'En persona', 1, 0),
        ('R08', 'Huésped H', '7710000008', '013', '2026-12-04', '2026-12-07', 'Confirmada', 'Teléfono', 4, 2),
        ('R09', 'Huésped I', '7710000009', '002', '2026-12-01', '2026-12-03', 'Confirmada', 'WhatsApp', 1, 0),
        ('R10', 'Huésped J', '7710000010', '006', '2026-12-02', '2026-12-04', 'Pendiente', 'Teléfono', 2, 0))
  AS v(codigo, nombre, telefono, habitacion, entrada, salida, estado, canal, adultos, ninos)
WHERE h.slug = 'hotel-demo-huejutla' AND r.numero = v.habitacion;

INSERT INTO reservation_history (reservation_id, usuario, texto)
SELECT r.id, 'Datos de demostración', 'Registrada como ' || lower(r.estado) || ' (datos de prueba).'
FROM reservations r JOIN hotels h ON h.id = r.hotel_id WHERE h.slug = 'hotel-demo-huejutla';

INSERT INTO hotels (slug, nombre, descripcion, direccion, telefono, servicios, publicado)
VALUES ('hotel-ejemplo-plaza', 'Hotel Ejemplo Plaza', 'Hotel sencillo frente a una plaza, ideal para estancias cortas de trabajo.', 'Av. Ficticia 45, Centro, Huejutla de Reyes, Hgo.', '771 000 0100', '["Wifi","TV","Aire acondicionado"]', true);
INSERT INTO rooms (hotel_id, numero, piso, tipo, capacidad, precio)
SELECT h.id, v.numero, v.piso, v.tipo, v.capacidad, v.precio FROM hotels h,
(VALUES ('1', 1, 'Sencilla', 2, 550), ('2', 1, 'Doble', 4, 720)) AS v(numero, piso, tipo, capacidad, precio)
WHERE h.slug = 'hotel-ejemplo-plaza';

INSERT INTO hotels (slug, nombre, descripcion, direccion, telefono, servicios, publicado)
VALUES ('posada-ejemplo-huasteca', 'Posada Ejemplo Huasteca', 'Posada familiar con alberca y estacionamiento, cerca de la salida a la carretera.', 'Carretera Ficticia km 2, Huejutla de Reyes, Hgo.', '771 000 0200', '["Wifi","Estacionamiento","Alberca","Admite mascotas","Desayuno incluido"]', true);
INSERT INTO rooms (hotel_id, numero, piso, tipo, capacidad, precio)
SELECT h.id, v.numero, v.piso, v.tipo, v.capacidad, v.precio FROM hotels h,
(VALUES ('A', 1, 'Doble', 4, 820), ('B', 1, 'Familiar', 6, 1150)) AS v(numero, piso, tipo, capacidad, precio)
WHERE h.slug = 'posada-ejemplo-huasteca';

COMMIT;
