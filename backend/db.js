// db.js
// Configura ed esporta un pool di connessioni verso PostgreSQL.
// Usiamo "pg" (driver nativo) invece di un ORM completo (Prisma/Sequelize)
// perche' per un progetto didattico con poche tabelle un query builder
// leggero rende piu' semplice mostrare ed spiegare le query SQL.

const { Pool } = require('pg');

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  // Render (e molti provider managed) richiedono SSL in produzione ma non
  // vogliamo forzarlo in locale con docker-compose: lo attiviamo solo se
  // la stringa di connessione punta a un host esterno (non "db").
  ssl: process.env.DATABASE_URL && process.env.DATABASE_URL.includes('render.com')
    ? { rejectUnauthorized: false }
    : false,
});

pool.on('error', (err) => {
  console.error('Errore inatteso sul pool PostgreSQL', err);
});

module.exports = pool;
