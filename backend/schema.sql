-- schema.sql
-- Schema del database di MatchSpot.
-- Viene eseguito automaticamente all'avvio del backend (vedi index.js -> initDb())
-- cosi' che il container "db" possa partire completamente vuoto: e' il backend
-- a creare le tabelle se non esistono ancora (idempotente grazie a IF NOT EXISTS).

CREATE TABLE IF NOT EXISTS utenti (
  id                    SERIAL PRIMARY KEY,
  nome                  VARCHAR(100) NOT NULL,
  cognome               VARCHAR(100) NOT NULL DEFAULT '',
  telefono              VARCHAR(30),
  email                 VARCHAR(150) NOT NULL UNIQUE,
  password_hash         VARCHAR(255) NOT NULL,
  ruolo                 VARCHAR(20) NOT NULL DEFAULT 'utente'
                        CHECK (ruolo IN ('utente', 'gestore', 'admin')),
  must_change_password  BOOLEAN NOT NULL DEFAULT FALSE,
  creato_il             TIMESTAMP NOT NULL DEFAULT NOW()
);

-- Aggiunge le colonne anche a database creati con una versione precedente
-- dello schema, senza dover ricreare le tabelle da zero.
ALTER TABLE utenti ADD COLUMN IF NOT EXISTS cognome VARCHAR(100) NOT NULL DEFAULT '';
ALTER TABLE utenti ADD COLUMN IF NOT EXISTS telefono VARCHAR(30);

CREATE TABLE IF NOT EXISTS campi (
  id                SERIAL PRIMARY KEY,
  nome              VARCHAR(150) NOT NULL,
  sport             VARCHAR(20) NOT NULL
                    CHECK (sport IN ('calcio', 'tennis', 'padel', 'basket')),
  tipo_superficie   VARCHAR(50) NOT NULL,
  indirizzo         VARCHAR(200) NOT NULL,
  prezzo_orario     NUMERIC(6,2) NOT NULL DEFAULT 0,
  gestore_id        INTEGER NOT NULL REFERENCES utenti(id) ON DELETE CASCADE,
  creato_il         TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS prenotazioni (
  id            SERIAL PRIMARY KEY,
  campo_id      INTEGER NOT NULL REFERENCES campi(id) ON DELETE CASCADE,
  utente_id     INTEGER NOT NULL REFERENCES utenti(id) ON DELETE CASCADE,
  data          DATE NOT NULL,
  ora_inizio    TIME NOT NULL,
  ora_fine      TIME NOT NULL,
  stato         VARCHAR(20) NOT NULL DEFAULT 'in_attesa'
                CHECK (stato IN ('in_attesa', 'confermata', 'rifiutata', 'annullata')),
  creato_il     TIMESTAMP NOT NULL DEFAULT NOW(),
  -- Evita due prenotazioni attive sullo stesso campo/data/ora di inizio
  UNIQUE (campo_id, data, ora_inizio)
);

CREATE TABLE IF NOT EXISTS notifiche (
  id          SERIAL PRIMARY KEY,
  utente_id   INTEGER NOT NULL REFERENCES utenti(id) ON DELETE CASCADE,
  messaggio   TEXT NOT NULL,
  letta       BOOLEAN NOT NULL DEFAULT FALSE,
  creato_il   TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_prenotazioni_campo_data ON prenotazioni(campo_id, data);
CREATE INDEX IF NOT EXISTS idx_campi_sport ON campi(sport);
