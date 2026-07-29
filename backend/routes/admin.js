// routes/admin.js
// Dashboard amministratore: statistiche globali e gestione ruoli utenti.

const express = require('express');
const pool = require('../db');
const { autentica, richiedeRuolo } = require('../middleware/auth');

const router = express.Router();

// GET /api/admin/stats - statistiche globali del sistema
router.get('/stats', autentica, richiedeRuolo('admin'), async (req, res) => {
  try {
    const [utenti, campi, prenotazioni, perSport, oggi] = await Promise.all([
      pool.query('SELECT COUNT(*)::int AS totale, ruolo FROM utenti GROUP BY ruolo'),
      pool.query('SELECT COUNT(*)::int AS totale FROM campi'),
      pool.query(`SELECT stato, COUNT(*)::int AS totale FROM prenotazioni GROUP BY stato`),
      pool.query('SELECT sport, COUNT(*)::int AS totale FROM campi GROUP BY sport'),
      pool.query(`SELECT COUNT(*)::int AS totale FROM prenotazioni WHERE data = CURRENT_DATE`),
    ]);

    res.json({
      utenti_per_ruolo: utenti.rows,
      totale_campi: campi.rows[0].totale,
      prenotazioni_per_stato: prenotazioni.rows,
      campi_per_sport: perSport.rows,
      prenotazioni_oggi: oggi.rows[0].totale,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ errore: 'Errore nel calcolo delle statistiche' });
  }
});

// GET /api/admin/prenotazioni - tutte le prenotazioni del sistema (per la dashboard admin)
router.get('/prenotazioni', autentica, richiedeRuolo('admin'), async (req, res) => {
  try {
    const risultato = await pool.query(
      `SELECT p.*, c.nome AS campo_nome, c.sport, u.nome AS utente_nome, u.cognome AS utente_cognome, u.email AS utente_email
       FROM prenotazioni p
       JOIN campi c ON c.id = p.campo_id
       JOIN utenti u ON u.id = p.utente_id
       ORDER BY p.creato_il DESC`
    );
    res.json({ prenotazioni: risultato.rows });
  } catch (err) {
    console.error(err);
    res.status(500).json({ errore: 'Errore nel recupero delle prenotazioni' });
  }
});

// GET /api/admin/utenti - elenco completo utenti
router.get('/utenti', autentica, richiedeRuolo('admin'), async (req, res) => {
  try {
    const risultato = await pool.query(
      'SELECT id, nome, cognome, telefono, email, ruolo, must_change_password, creato_il FROM utenti ORDER BY creato_il DESC'
    );
    res.json({ utenti: risultato.rows });
  } catch (err) {
    console.error(err);
    res.status(500).json({ errore: 'Errore nel recupero utenti' });
  }
});

// PUT /api/admin/utenti/:id/ruolo - cambia il ruolo di un utente
router.put('/utenti/:id/ruolo', autentica, richiedeRuolo('admin'), async (req, res) => {
  const { ruolo } = req.body;
  if (!['utente', 'gestore', 'admin'].includes(ruolo)) {
    return res.status(400).json({ errore: 'Ruolo non valido' });
  }

  try {
    const risultato = await pool.query(
      'UPDATE utenti SET ruolo = $1 WHERE id = $2 RETURNING id, nome, email, ruolo',
      [ruolo, req.params.id]
    );
    if (risultato.rows.length === 0) return res.status(404).json({ errore: 'Utente non trovato' });
    res.json({ utente: risultato.rows[0] });
  } catch (err) {
    console.error(err);
    res.status(500).json({ errore: 'Errore nell\'aggiornamento del ruolo' });
  }
});

module.exports = router;
