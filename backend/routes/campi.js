const express = require('express');
const pool = require('../db');
const { autentica, richiedeRuolo } = require('../middleware/auth');

const router = express.Router();

const COLORI_SPORT = {
  calcio: '#2D6A4F',
  tennis: '#8B5E3C',
  padel: '#1E3A5F',
  basket: '#E85D04',
};

const ORA_APERTURA = 8;
const ORA_CHIUSURA = 23;

router.get('/', async (req, res) => {
  const { sport } = req.query;
  try {
    const params = [];
    let query = 'SELECT c.*, u.nome AS gestore_nome FROM campi c JOIN utenti u ON u.id = c.gestore_id';
    if (sport) {
      params.push(sport);
      query += ' WHERE c.sport = $1';
    }
    query += ' ORDER BY c.creato_il DESC';
    const risultato = await pool.query(query, params);
    const campi = risultato.rows.map((c) => ({ ...c, colore: COLORI_SPORT[c.sport] || '#2D6A4F' }));
    res.json({ campi });
  } catch (err) {
    console.error(err);
    res.status(500).json({ errore: 'Errore nel recupero dei campi' });
  }
});

router.get('/:id', async (req, res) => {
  try {
    const risultato = await pool.query(
      'SELECT c.*, u.nome AS gestore_nome FROM campi c JOIN utenti u ON u.id = c.gestore_id WHERE c.id = $1',
      [req.params.id]
    );
    if (risultato.rows.length === 0) return res.status(404).json({ errore: 'Campo non trovato' });
    const campo = risultato.rows[0];
    res.json({ campo: { ...campo, colore: COLORI_SPORT[campo.sport] || '#2D6A4F' } });
  } catch (err) {
    console.error(err);
    res.status(500).json({ errore: 'Errore nel recupero del campo' });
  }
});

router.get('/:id/slot', async (req, res) => {
  const { data } = req.query;
  if (!data) return res.status(400).json({ errore: 'Parametro "data" obbligatorio (YYYY-MM-DD)' });
  try {
    const prenotazioni = await pool.query(
      `SELECT ora_inizio, stato FROM prenotazioni
       WHERE campo_id = $1 AND data = $2 AND stato IN ('in_attesa', 'confermata')`,
      [req.params.id, data]
    );
    const occupati = new Map(prenotazioni.rows.map((p) => [p.ora_inizio.slice(0, 5), p.stato]));
    const slot = [];
    for (let ora = ORA_APERTURA; ora < ORA_CHIUSURA; ora++) {
      const orario = `${String(ora).padStart(2, '0')}:00`;
      slot.push({ orario, stato: occupati.get(orario) || 'libero' });
    }
    res.json({ data, slot });
  } catch (err) {
    console.error(err);
    res.status(500).json({ errore: 'Errore nel calcolo della disponibilita' });
  }
});

router.post('/', autentica, richiedeRuolo('gestore', 'admin'), async (req, res) => {
  const { nome, sport, tipo_superficie, indirizzo, prezzo_orario } = req.body;
  if (!nome || !sport || !tipo_superficie || !indirizzo) {
    return res.status(400).json({ errore: 'Tutti i campi sono obbligatori' });
  }
  if (!COLORI_SPORT[sport]) {
    return res.status(400).json({ errore: 'Sport non valido' });
  }
  try {
    const risultato = await pool.query(
      `INSERT INTO campi (nome, sport, tipo_superficie, indirizzo, prezzo_orario, gestore_id)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
      [nome, sport, tipo_superficie, indirizzo, prezzo_orario || 0, req.utente.id]
    );
    res.status(201).json({ campo: risultato.rows[0] });
  } catch (err) {
    console.error(err);
    res.status(500).json({ errore: 'Errore nella creazione del campo' });
  }
});

router.put('/:id', autentica, richiedeRuolo('gestore', 'admin'), async (req, res) => {
  const { nome, tipo_superficie, indirizzo, prezzo_orario } = req.body;
  try {
    const esistente = await pool.query('SELECT * FROM campi WHERE id = $1', [req.params.id]);
    if (esistente.rows.length === 0) return res.status(404).json({ errore: 'Campo non trovato' });
    const campo = esistente.rows[0];
    if (req.utente.ruolo !== 'admin' && campo.gestore_id !== req.utente.id) {
      return res.status(403).json({ errore: 'Non sei il gestore di questo campo' });
    }
    const aggiornato = await pool.query(
      `UPDATE campi SET
         nome = COALESCE($1, nome),
         tipo_superficie = COALESCE($2, tipo_superficie),
         indirizzo = COALESCE($3, indirizzo),
         prezzo_orario = COALESCE($4, prezzo_orario)
       WHERE id = $5 RETURNING *`,
      [nome, tipo_superficie, indirizzo, prezzo_orario, req.params.id]
    );
    res.json({ campo: aggiornato.rows[0] });
  } catch (err) {
    console.error(err);
    res.status(500).json({ errore: 'Errore nella modifica del campo' });
  }
});

router.get('/gestore/miei', autentica, richiedeRuolo('gestore', 'admin'), async (req, res) => {
  try {
    const risultato = await pool.query('SELECT * FROM campi WHERE gestore_id = $1 ORDER BY creato_il DESC', [req.utente.id]);
    res.json({ campi: risultato.rows });
  } catch (err) {
    console.error(err);
    res.status(500).json({ errore: 'Errore nel recupero dei campi' });
  }
});

module.exports = router;
