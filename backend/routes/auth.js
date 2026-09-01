const express = require('express');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const pool = require('../db');
const { autentica } = require('../middleware/auth');

const router = express.Router();
const SALT_ROUNDS = 10;

function creaToken(utente) {
  return jwt.sign(
    {
      id: utente.id,
      ruolo: utente.ruolo,
      nome: utente.nome,
      cognome: utente.cognome,
      mustChangePassword: utente.must_change_password,
    },
    process.env.JWT_SECRET,
    { expiresIn: '8h' }
  );
}

router.post('/register', async (req, res) => {
  const { nome, cognome, telefono, email, password } = req.body;
  if (!nome || !cognome || !email || !password) {
    return res.status(400).json({ errore: 'Nome, cognome, email e password sono obbligatori' });
  }
  if (password.length < 6) {
    return res.status(400).json({ errore: 'La password deve avere almeno 6 caratteri' });
  }
  try {
    const esistente = await pool.query('SELECT id FROM utenti WHERE email = $1', [email.toLowerCase()]);
    if (esistente.rows.length > 0) {
      return res.status(409).json({ errore: 'Email gia registrata' });
    }
    const hash = await bcrypt.hash(password, SALT_ROUNDS);
    const risultato = await pool.query(
      `INSERT INTO utenti (nome, cognome, telefono, email, password_hash, ruolo, must_change_password)
       VALUES ($1, $2, $3, $4, $5, 'utente', FALSE)
       RETURNING id, nome, cognome, telefono, email, ruolo, must_change_password`,
      [nome, cognome, telefono || null, email.toLowerCase(), hash]
    );
    const utente = risultato.rows[0];
    const token = creaToken(utente);
    res.status(201).json({ token, utente });
  } catch (err) {
    console.error(err);
    res.status(500).json({ errore: 'Errore durante la registrazione' });
  }
});

router.post('/login', async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) {
    return res.status(400).json({ errore: 'Email e password sono obbligatori' });
  }
  try {
    const risultato = await pool.query('SELECT * FROM utenti WHERE email = $1', [email.toLowerCase()]);
    const utente = risultato.rows[0];
    if (!utente) return res.status(401).json({ errore: 'Credenziali non valide' });
    const passwordOk = await bcrypt.compare(password, utente.password_hash);
    if (!passwordOk) return res.status(401).json({ errore: 'Credenziali non valide' });
    const token = creaToken(utente);
    res.json({
      token,
      utente: {
        id: utente.id,
        nome: utente.nome,
        cognome: utente.cognome,
        telefono: utente.telefono,
        email: utente.email,
        ruolo: utente.ruolo,
        must_change_password: utente.must_change_password,
      },
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ errore: 'Errore durante il login' });
  }
});

router.put('/cambia-password', autentica, async (req, res) => {
  const { vecchiaPassword, nuovaPassword } = req.body;
  if (!nuovaPassword || nuovaPassword.length < 6) {
    return res.status(400).json({ errore: 'La nuova password deve avere almeno 6 caratteri' });
  }
  try {
    const risultato = await pool.query('SELECT * FROM utenti WHERE id = $1', [req.utente.id]);
    const utente = risultato.rows[0];
    if (!utente) return res.status(404).json({ errore: 'Utente non trovato' });
    if (!utente.must_change_password) {
      const ok = await bcrypt.compare(vecchiaPassword || '', utente.password_hash);
      if (!ok) return res.status(401).json({ errore: 'Vecchia password errata' });
    }
    const nuovoHash = await bcrypt.hash(nuovaPassword, SALT_ROUNDS);
    await pool.query(
      'UPDATE utenti SET password_hash = $1, must_change_password = FALSE WHERE id = $2',
      [nuovoHash, req.utente.id]
    );
    res.json({ messaggio: 'Password aggiornata con successo' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ errore: 'Errore durante il cambio password' });
  }
});

router.get('/me', autentica, async (req, res) => {
  try {
    const risultato = await pool.query(
      'SELECT id, nome, cognome, telefono, email, ruolo, must_change_password FROM utenti WHERE id = $1',
      [req.utente.id]
    );
    if (risultato.rows.length === 0) return res.status(404).json({ errore: 'Utente non trovato' });
    res.json({ utente: risultato.rows[0] });
  } catch (err) {
    console.error(err);
    res.status(500).json({ errore: 'Errore nel recupero utente' });
  }
});

module.exports = router;
