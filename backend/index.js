// index.js
// Entry point del backend MatchSpot.
//
// Responsabilita' di questo file:
// 1. Caricare la configurazione da variabili d'ambiente (dotenv)
// 2. Connettersi a PostgreSQL con retry (il container "db" potrebbe non
//    essere ancora pronto ad accettare connessioni quando parte "backend")
// 3. Creare lo schema del database se non esiste (idempotente)
// 4. Creare l'admin di default al primissimo avvio
// 5. Esporre le rotte REST e un endpoint di health check per Docker/Render

require('dotenv').config();
const express = require('express');
const cors = require('cors');
const bcrypt = require('bcrypt');
const fs = require('fs');
const path = require('path');
const pool = require('./db');

const authRoutes = require('./routes/auth');
const campiRoutes = require('./routes/campi');
const prenotazioniRoutes = require('./routes/prenotazioni');
const notificheRoutes = require('./routes/notifiche');
const adminRoutes = require('./routes/admin');

const app = express();
const PORT = process.env.PORT || 4000;

app.use(cors({ origin: process.env.CORS_ORIGIN || '*' }));
app.use(express.json());

// --- Health check --------------------------------------------------------
// Endpoint usato da: healthcheck di docker-compose, Render (per capire se il
// servizio e' vivo prima di instradargli traffico) e da chiunque voglia
// verificare rapidamente lo stato dell'app e della connessione al DB.
app.get('/api/health', async (req, res) => {
  try {
    await pool.query('SELECT 1');
    res.status(200).json({ stato: 'ok', database: 'connesso' });
  } catch (err) {
    res.status(503).json({ stato: 'errore', database: 'non raggiungibile' });
  }
});

// --- Rotte applicative -----------------------------------------------------
app.use('/api/auth', authRoutes);
app.use('/api/campi', campiRoutes);
app.use('/api/prenotazioni', prenotazioniRoutes);
app.use('/api/notifiche', notificheRoutes);
app.use('/api/admin', adminRoutes);

// Gestione errori generici non catturati dalle singole rotte
app.use((err, req, res, next) => {
  console.error('Errore non gestito:', err);
  res.status(500).json({ errore: 'Errore interno del server' });
});

// --- Inizializzazione database ---------------------------------------------

// Attende che PostgreSQL sia raggiungibile, riprovando con backoff fisso.
// Necessario perche' in docker-compose "depends_on" garantisce solo l'ordine
// di avvio dei container, non che il servizio dentro sia gia' pronto.
async function attendiDatabase(tentativiMax = 20, attesaMs = 2000) {
  for (let tentativo = 1; tentativo <= tentativiMax; tentativo++) {
    try {
      await pool.query('SELECT 1');
      console.log('Connessione a PostgreSQL riuscita');
      return;
    } catch (err) {
      console.log(`Database non ancora pronto (tentativo ${tentativo}/${tentativiMax})...`);
      await new Promise((r) => setTimeout(r, attesaMs));
    }
  }
  throw new Error('Impossibile connettersi al database dopo diversi tentativi');
}

// Esegue schema.sql per creare le tabelle se non esistono ancora
async function inizializzaSchema() {
  const schema = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
  await pool.query(schema);
  console.log('Schema del database verificato/creato');
}

// Crea l'admin di default se non esiste ancora nessun admin nel sistema
async function creaAdminDiDefault() {
  const esistente = await pool.query("SELECT id FROM utenti WHERE ruolo = 'admin' LIMIT 1");
  if (esistente.rows.length > 0) {
    console.log('Admin gia presente, salto la creazione');
    return;
  }

  const email = process.env.DEFAULT_ADMIN_EMAIL || 'admin';
  const password = process.env.DEFAULT_ADMIN_PASSWORD || 'Admin123!';
  const hash = await bcrypt.hash(password, 10);

  await pool.query(
    `INSERT INTO utenti (nome, email, password_hash, ruolo, must_change_password)
     VALUES ('Amministratore', $1, $2, 'admin', TRUE)`,
    [email.toLowerCase(), hash]
  );

  console.log('----------------------------------------------------');
  console.log('Admin di default creato al primo avvio:');
  console.log(`  email:    ${email}`);
  console.log(`  password: ${password}`);
  console.log('  Cambio password obbligatorio al primo accesso.');
  console.log('----------------------------------------------------');
}

async function avvia() {
  try {
    await attendiDatabase();
    await inizializzaSchema();
    await creaAdminDiDefault();

    app.listen(PORT, () => {
      console.log(`Backend MatchSpot in ascolto sulla porta ${PORT}`);
    });
  } catch (err) {
    console.error('Errore fatale in fase di avvio:', err);
    process.exit(1);
  }
}

avvia();
