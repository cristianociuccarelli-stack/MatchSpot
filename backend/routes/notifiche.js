// routes/notifiche.js
// Notifiche in-app per confermare/rifiutare prenotazioni.

const express = require('express');
const pool = require('../db');
const { autentica } = require('../middleware/auth');

const router = express.Router();

// GET /api/notifiche - elenco notifiche dell'utente autenticato (piu recenti prima)
router.get('/', autentica, async (req, res) => {
  try {
    const risultato = await pool.query(
      'SELECT * FROM notifiche WHERE utente_id = $1 ORDER BY creato_il DESC LIMIT 50',
      [req.utente.id]
    );
    res.json({ notifiche: risultato.rows });
  } catch (err) {
    console.error(err);
    res.status(500).json({ errore: 'Errore nel recupero delle notifiche' });
  }
});

// PUT /api/notifiche/:id/letta - segna una notifica come letta
router.put('/:id/letta', autentica, async (req, res) => {
  try {
    const risultato = await pool.query(
      'UPDATE notifiche SET letta = TRUE WHERE id = $1 AND utente_id = $2 RETURNING *',
      [req.params.id, req.utente.id]
    );
    if (risultato.rows.length === 0) return res.status(404).json({ errore: 'Notifica non trovata' });
    res.json({ notifica: risultato.rows[0] });
  } catch (err) {
    console.error(err);
    res.status(500).json({ errore: 'Errore nell\'aggiornamento della notifica' });
  }
});

module.exports = router;
