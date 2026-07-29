// routes/prenotazioni.js
// Creazione prenotazioni da parte dell'utente, elenco prenotazioni,
// conferma/rifiuto da parte del gestore (con generazione di una notifica).

const express = require('express');
const pool = require('../db');
const { autentica, richiedeRuolo } = require('../middleware/auth');

const router = express.Router();

function oraFine(oraInizio) {
  const [h] = oraInizio.split(':').map(Number);
  return `${String(h + 1).padStart(2, '0')}:00`;
}

// POST /api/prenotazioni - l'utente richiede uno slot (stato iniziale: in_attesa)
router.post('/', autentica, richiedeRuolo('utente', 'gestore', 'admin'), async (req, res) => {
  const { campo_id, data, ora_inizio } = req.body;
  if (!campo_id || !data || !ora_inizio) {
    return res.status(400).json({ errore: 'campo_id, data e ora_inizio sono obbligatori' });
  }

  try {
    const risultato = await pool.query(
      `INSERT INTO prenotazioni (campo_id, utente_id, data, ora_inizio, ora_fine, stato)
       VALUES ($1, $2, $3, $4, $5, 'in_attesa') RETURNING *`,
      [campo_id, req.utente.id, data, ora_inizio, oraFine(ora_inizio)]
    );

    // Notifica al gestore del campo che c'e' una nuova richiesta da valutare
    const campo = await pool.query('SELECT gestore_id, nome FROM campi WHERE id = $1', [campo_id]);
    if (campo.rows.length > 0) {
      await pool.query(
        `INSERT INTO notifiche (utente_id, messaggio)
         VALUES ($1, $2)`,
        [campo.rows[0].gestore_id, `Nuova richiesta di prenotazione per "${campo.rows[0].nome}" il ${data} alle ${ora_inizio}`]
      );
    }

    res.status(201).json({ prenotazione: risultato.rows[0] });
  } catch (err) {
    if (err.code === '23505') {
      // violazione del vincolo UNIQUE(campo_id, data, ora_inizio)
      return res.status(409).json({ errore: 'Slot gia occupato, scegline un altro' });
    }
    console.error(err);
    res.status(500).json({ errore: 'Errore nella creazione della prenotazione' });
  }
});

// GET /api/prenotazioni/mie - prenotazioni dell'utente autenticato
router.get('/mie', autentica, async (req, res) => {
  try {
    const risultato = await pool.query(
      `SELECT p.*, c.nome AS campo_nome, c.sport
       FROM prenotazioni p JOIN campi c ON c.id = p.campo_id
       WHERE p.utente_id = $1
       ORDER BY p.data DESC, p.ora_inizio DESC`,
      [req.utente.id]
    );
    res.json({ prenotazioni: risultato.rows });
  } catch (err) {
    console.error(err);
    res.status(500).json({ errore: 'Errore nel recupero delle prenotazioni' });
  }
});

// GET /api/prenotazioni/gestore - prenotazioni ricevute sui campi del gestore
router.get('/gestore', autentica, richiedeRuolo('gestore', 'admin'), async (req, res) => {
  try {
    const risultato = await pool.query(
      `SELECT p.*, c.nome AS campo_nome, c.sport, u.nome AS utente_nome, u.cognome AS utente_cognome, u.email AS utente_email
       FROM prenotazioni p
       JOIN campi c ON c.id = p.campo_id
       JOIN utenti u ON u.id = p.utente_id
       WHERE c.gestore_id = $1
       ORDER BY p.data DESC, p.ora_inizio DESC`,
      [req.utente.id]
    );
    res.json({ prenotazioni: risultato.rows });
  } catch (err) {
    console.error(err);
    res.status(500).json({ errore: 'Errore nel recupero delle prenotazioni' });
  }
});

// PUT /api/prenotazioni/:id/stato - il gestore conferma o rifiuta
router.put('/:id/stato', autentica, richiedeRuolo('gestore', 'admin'), async (req, res) => {
  const { stato } = req.body; // 'confermata' | 'rifiutata'
  if (!['confermata', 'rifiutata'].includes(stato)) {
    return res.status(400).json({ errore: 'Stato non valido' });
  }

  try {
    const prenotazione = await pool.query(
      `SELECT p.*, c.gestore_id, c.nome AS campo_nome
       FROM prenotazioni p JOIN campi c ON c.id = p.campo_id WHERE p.id = $1`,
      [req.params.id]
    );
    if (prenotazione.rows.length === 0) return res.status(404).json({ errore: 'Prenotazione non trovata' });

    const p = prenotazione.rows[0];
    if (req.utente.ruolo !== 'admin' && p.gestore_id !== req.utente.id) {
      return res.status(403).json({ errore: 'Non gestisci questo campo' });
    }

    const aggiornata = await pool.query('UPDATE prenotazioni SET stato = $1 WHERE id = $2 RETURNING *', [stato, req.params.id]);

    const messaggio = stato === 'confermata'
      ? `La tua prenotazione per "${p.campo_nome}" il ${p.data.toISOString().slice(0, 10)} alle ${p.ora_inizio.slice(0, 5)} e' stata confermata`
      : `La tua prenotazione per "${p.campo_nome}" il ${p.data.toISOString().slice(0, 10)} alle ${p.ora_inizio.slice(0, 5)} e' stata rifiutata`;

    await pool.query('INSERT INTO notifiche (utente_id, messaggio) VALUES ($1, $2)', [p.utente_id, messaggio]);

    res.json({ prenotazione: aggiornata.rows[0] });
  } catch (err) {
    console.error(err);
    res.status(500).json({ errore: 'Errore nell\'aggiornamento della prenotazione' });
  }
});

// PUT /api/prenotazioni/:id/annulla - l'utente annulla una propria prenotazione
router.put('/:id/annulla', autentica, async (req, res) => {
  try {
    const risultato = await pool.query(
      `UPDATE prenotazioni SET stato = 'annullata'
       WHERE id = $1 AND utente_id = $2 RETURNING *`,
      [req.params.id, req.utente.id]
    );
    if (risultato.rows.length === 0) return res.status(404).json({ errore: 'Prenotazione non trovata' });
    res.json({ prenotazione: risultato.rows[0] });
  } catch (err) {
    console.error(err);
    res.status(500).json({ errore: 'Errore nell\'annullamento' });
  }
});

module.exports = router;
