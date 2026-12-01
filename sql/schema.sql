-- =========================================================
-- HotelesWeb · Esquema de base de datos (PostgreSQL / Neon)
-- Ejecutar una vez en el SQL Editor de Neon.
-- =========================================================

-- Necesaria para impedir dos reservaciones confirmadas que se crucen.
CREATE EXTENSION IF NOT EXISTS btree_gist;

CREATE TABLE IF NOT EXISTS hotels (
  id           SERIAL PRIMARY KEY,
  slug         TEXT NOT NULL UNIQUE,              -- identificador público (URL de la ficha)
  nombre       TEXT NOT NULL,
  descripcion  TEXT NOT NULL DEFAULT '',
  direccion    TEXT NOT NULL DEFAULT '',
  telefono     TEXT NOT NULL DEFAULT '',
  check_in     TEXT NOT NULL DEFAULT '15:00',
  check_out    TEXT NOT NULL DEFAULT '12:00',
  servicios    JSONB NOT NULL DEFAULT '[]',
  publicado    BOOLEAN NOT NULL DEFAULT false,    -- visible en el catálogo público
  actualizado  TIMESTAMPTZ NOT NULL DEFAULT now(),
  creado       TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS users (
  id             SERIAL PRIMARY KEY,
  hotel_id       INT NOT NULL REFERENCES hotels(id) ON DELETE CASCADE,
  nombre         TEXT NOT NULL,
  email          TEXT NOT NULL UNIQUE,            -- se guarda en minúsculas
  password_hash  TEXT NOT NULL,                   -- scrypt, nunca la contraseña
  rol            TEXT NOT NULL CHECK (rol IN ('admin', 'recepcion')),
  activo         BOOLEAN NOT NULL DEFAULT true,
  creado         TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS rooms (
  id         SERIAL PRIMARY KEY,
  hotel_id   INT NOT NULL REFERENCES hotels(id) ON DELETE CASCADE,
  numero     TEXT NOT NULL,
  piso       INT  NOT NULL DEFAULT 1 CHECK (piso BETWEEN 0 AND 50),
  tipo       TEXT NOT NULL,
  capacidad  INT  NOT NULL CHECK (capacidad BETWEEN 1 AND 20),
  precio     INT  NOT NULL CHECK (precio >= 0),
  UNIQUE (hotel_id, numero)
);

CREATE TABLE IF NOT EXISTS reservations (
  id          SERIAL PRIMARY KEY,
  hotel_id    INT  NOT NULL REFERENCES hotels(id) ON DELETE CASCADE,
  codigo      TEXT NOT NULL,                      -- R01, R02… por hotel
  room_id     INT  NOT NULL REFERENCES rooms(id), -- no se puede borrar una habitación con reservaciones
  nombre      TEXT NOT NULL,
  telefono    TEXT NOT NULL,
  correo      TEXT NOT NULL DEFAULT '',
  adultos     INT  NOT NULL CHECK (adultos >= 1),
  ninos       INT  NOT NULL DEFAULT 0 CHECK (ninos >= 0),
  entrada     DATE NOT NULL,
  salida      DATE NOT NULL,                      -- la noche de salida queda libre
  estado      TEXT NOT NULL CHECK (estado IN ('Pendiente', 'Confirmada', 'Cancelada')),
  canal       TEXT NOT NULL DEFAULT 'WhatsApp',
  notas       TEXT NOT NULL DEFAULT '',
  creado      TIMESTAMPTZ NOT NULL DEFAULT now(),
  actualizado TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (hotel_id, codigo),
  CHECK (salida > entrada),
  -- Regla principal: dos reservaciones CONFIRMADAS de la misma habitación no pueden compartir noches.
  CONSTRAINT sin_doble_confirmacion
    EXCLUDE USING gist (room_id WITH =, daterange(entrada, salida) WITH &&)
    WHERE (estado = 'Confirmada')
);
CREATE INDEX IF NOT EXISTS reservations_hotel_entrada_idx ON reservations (hotel_id, entrada);

CREATE TABLE IF NOT EXISTS reservation_history (
  id              SERIAL PRIMARY KEY,
  reservation_id  INT NOT NULL REFERENCES reservations(id) ON DELETE CASCADE,
  fecha           TIMESTAMPTZ NOT NULL DEFAULT now(),
  usuario         TEXT NOT NULL DEFAULT '',
  texto           TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS reservation_history_res_idx ON reservation_history (reservation_id);
